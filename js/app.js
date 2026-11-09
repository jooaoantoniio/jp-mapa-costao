'use strict';
/* =============================================================
   JP Mapa — Costão do Santinho · app.js
   Senha, painel lateral, cartões (prédio → sala → equipamento),
   cadastro rápido, fotos, vistoria, filtros, busca, GPS,
   planilha CSV e backup.
   ============================================================= */

/* Hash SHA-256 da senha de acesso. Senha provisória: costao2026
   Para trocar, veja o README (seção "Trocar a senha"). */
const SENHA_HASH = '6dcb44f4800f4fbe0486eeafcc9cfcc8947ac8cf931d8ce2a6bbbc2c263119ed';

const App = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = UI.esc;
  const K_SESSAO = 'jpmapa-costao:sessao';
  const K_BEMVINDO = 'jpmapa-costao:bemvindo';

  const est = {
    filtros: { ocultos: new Set(), somenteDefeito: false, mostrarNomes: false },
    /* Cartão aberto:
       { tipo: 'eq', id }                         → equipamento externo (no mapa)
       { tipo: 'predio', id, sala?, eq? }         → prédio, sala ou equipamento dentro da sala
       { tipo: 'gps' }                            → minha localização */
    cartao: null,
    armado: null,
    modo: null,            // null | 'desenho' | 'contorno'
    desenhoPara: null,     // id do prédio que está ganhando contorno
    legendaAberta: !UI.ehCelular()
  };

  /* ================= Senha ================= */
  async function sha256(texto) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  window.gerarHashSenha = async (s) => { const h = await sha256(s); console.log(h); return h; };

  function sessaoValida() {
    try { return localStorage.getItem(K_SESSAO) === SENHA_HASH; } catch (e) { return false; }
  }

  function telaSenha() {
    const tela = $('#tela-senha');
    tela.hidden = false;
    const form = $('#form-senha'), inp = $('#campo-senha'), erro = $('#erro-senha'), btn = form.querySelector('button');
    setTimeout(() => inp.focus(), 50);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      erro.hidden = true;
      if (!window.crypto || !crypto.subtle) {
        erro.textContent = 'Este navegador não permite verificar a senha aqui. Abra o site pelo endereço https:// ou por localhost.';
        erro.hidden = false;
        return;
      }
      btn.disabled = true;
      const ok = (await sha256(inp.value)) === SENHA_HASH;
      if (ok) {
        try { localStorage.setItem(K_SESSAO, SENHA_HASH); } catch (er) { /* ok */ }
        tela.hidden = true;
        iniciarApp();
      } else {
        await new Promise((r) => setTimeout(r, 700));
        erro.textContent = 'Senha incorreta. Tente novamente.';
        erro.hidden = false;
        form.classList.remove('tremer'); void form.offsetWidth; form.classList.add('tremer');
        inp.select();
      }
      btn.disabled = false;
    });
  }

  function sair() {
    try { localStorage.removeItem(K_SESSAO); } catch (e) { /* ok */ }
    location.reload();
  }

  /* ================= Início ================= */
  function iniciarApp() {
    $('#app').hidden = false;
    Store.init({ aoErro: (m) => UI.toast(m, 'erro', 7000) });
    try {
      MapView.montar($('#mapa'), {
        filtros: est.filtros,
        callbacks: {
          aoSelecionar: (id) => abrirCartao({ tipo: 'eq', id }),
          aoSelecionarArea: (id) => abrirCartao({ tipo: 'predio', id }),
          aoClicarFundo: () => { if (est.cartao && est.cartao.tipo !== 'gps') fecharCartao(); },
          aoMover: (id, lat, lng) => {
            if (Store.moverEquipamento(id, lat, lng)) UI.toast('Posição atualizada.', 'sucesso', 1500);
            atualizar();
          },
          aoColocar: colocar,
          aoCriarArea: novaArea,
          aoGPS: () => { if (est.cartao && est.cartao.tipo === 'gps') renderCartao(); },
          aoClicarGPS: () => abrirCartao({ tipo: 'gps' }),
          aoErroGPS: erroGPS
        }
      });
    } catch (e) {
      $('#mapa').innerHTML = `<div class="erro-mapa">${UI.icone('alerta', 30)}<p>Não foi possível carregar o mapa.<br>Verifique a internet e recarregue a página.</p></div>`;
    }
    ligarEventos();
    atualizarBotaoCamada();
    atualizar();
    boasVindas();
  }

  function atualizar() {
    MapView.definirFiltros(est.filtros);
    MapView.renderizar(Store.externos());
    MapView.renderAreas(Store.predios(), resumoPredio);
    renderPainel();
    renderLegenda();
    renderCartao();
  }

  /* ================= Utilitários de dados ================= */
  function contarPorTipo(lista) {
    const n = {};
    lista.forEach((e) => { n[e.tipo] = (n[e.tipo] || 0) + 1; });
    return n;
  }
  const ordenarEqs = (l) => l.slice().sort((a, b) =>
    (TIPOS_ORDEM.indexOf(a.tipo) - TIPOS_ORDEM.indexOf(b.tipo)) || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));

  const externosDentro = (p) => (p.pontos.length >= 3
    ? Store.externos().filter((e) => e.lat !== null && MapView.dentro(e.lat, e.lng, p.pontos)) : []);

  function statsPredio(p) {
    const internos = Store.doPredio(p.id);
    const ext = externosDentro(p);
    const todos = internos.concat(ext);
    return {
      salas: p.salas.length, internos, ext, total: todos.length,
      vist: p.salas.filter((s) => s.vistoriadaEm).length,
      def: todos.filter((e) => e.status === 'defeito').length
    };
  }
  function resumoPredio(p) {
    const s = statsPredio(p);
    return `${UI.plural(s.salas, 'sala', 'salas')} · ${s.total} equip.`;
  }

  function ordemAndar(a) {
    const k = chave(a);
    if (!k) return 9999;
    if (/subsolo/.test(k)) return -10 + (parseInt(k.replace(/\D/g, ''), 10) || 0) * -1;
    if (/terreo/.test(k)) return 0;
    const n = parseInt(k.replace(/\D/g, ''), 10);
    return isNaN(n) ? 500 : n;
  }
  function salasPorAndar(p) {
    const grupos = new Map();
    p.salas.forEach((s) => {
      const k = s.andar || '';
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(s);
    });
    return Array.from(grupos.entries())
      .sort((a, b) => ordemAndar(a[0]) - ordemAndar(b[0]) || a[0].localeCompare(b[0], 'pt-BR'))
      .map(([andar, salas]) => [andar, salas.sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR', { numeric: true }))]);
  }

  /* ================= Eventos fixos ================= */
  function ligarEventos() {
    $('#btn-zoom-mais').onclick = () => MapView.zoomMais();
    $('#btn-zoom-menos').onclick = () => MapView.zoomMenos();
    $('#btn-inicio').onclick = () => MapView.inicio();
    $('#btn-camada').onclick = () => { MapView.alternarCamada(); atualizarBotaoCamada(); };
    $('#btn-gps').onclick = alternarGPS;
    $('#btn-area').onclick = () => desenharArea(null);
    $('#btn-painel').onclick = () => gaveta(true);
    $('#gaveta-fundo').onclick = () => gaveta(false);

    // Painel lateral
    const painel = $('#painel');
    painel.addEventListener('click', (e) => {
      const armar = e.target.closest('[data-armar]');
      if (armar) { if (est.armado === armar.dataset.armar) desarmar(); else armarTipo(armar.dataset.armar); return; }
      const pr = e.target.closest('[data-predio]');
      if (pr) { abrirPredio(pr.dataset.predio, true); return; }
      const b = e.target.closest('[data-acao]');
      if (!b) return;
      if (b.dataset.acao === 'fechar-gaveta') gaveta(false);
      if (b.dataset.acao === 'todos') { est.filtros.ocultos = est.filtros.ocultos.size ? new Set() : new Set(TIPOS_ORDEM); atualizar(); }
      if (b.dataset.acao === 'desenhar') { if (UI.ehCelular()) gaveta(false); desenharArea(null); }
    });
    painel.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.filtro) { if (t.checked) est.filtros.ocultos.delete(t.dataset.filtro); else est.filtros.ocultos.add(t.dataset.filtro); }
      else if (t.dataset.opcao === 'defeito') est.filtros.somenteDefeito = t.checked;
      else if (t.dataset.opcao === 'nomes') est.filtros.mostrarNomes = t.checked;
      else return;
      atualizar();
    });

    // Cartão
    $('#cartao').addEventListener('click', (e) => {
      const c = est.cartao;
      const sala = e.target.closest('[data-sala]');
      if (sala && c) { est.cartao = { tipo: 'predio', id: c.id, sala: sala.dataset.sala }; renderCartao(true); return; }
      const eqi = e.target.closest('[data-eq]');
      if (eqi && c) { est.cartao = { ...c, eq: eqi.dataset.eq }; renderCartao(true); return; }
      const ext = e.target.closest('[data-eq-ext]');
      if (ext) { abrirCartao({ tipo: 'eq', id: ext.dataset.eqExt }); MapView.focar(ext.dataset.eqExt); return; }
      const b = e.target.closest('[data-acao]');
      if (!b || !c) return;
      const eqId = c.tipo === 'eq' ? c.id : c.eq;
      switch (b.dataset.acao) {
        case 'fechar': fecharCartao(); break;
        case 'voltar-predio': est.cartao = { tipo: 'predio', id: c.id }; renderCartao(true); break;
        case 'voltar-sala': est.cartao = { tipo: 'predio', id: c.id, sala: c.sala }; renderCartao(true); break;
        case 'centralizar': MapView.focar(eqId); break;
        case 'editar': editarEquipamento(eqId); break;
        case 'duplicar': duplicar(eqId); break;
        case 'excluir': excluirEquipamento(eqId); break;
        case 'ver-foto': verFoto(eqId); break;
        case 'ver-predio': MapView.focarArea(c.id); break;
        case 'editar-predio': editarPredio(c.id); break;
        case 'contorno': editarContorno(c.id); break;
        case 'desenhar-predio': desenharArea(c.id); break;
        case 'excluir-predio': excluirPredio(c.id); break;
        case 'nova-sala': novaSala(c.id); break;
        case 'editar-sala': editarSala(c.id, c.sala); break;
        case 'excluir-sala': excluirSala(c.id, c.sala); break;
        case 'vistoria': alternarVistoria(c.id, c.sala); break;
        case 'add-eq': adicionarNaSala(c.id, c.sala); break;
        case 'gps-cadastrar': cadastrarAqui(); break;
        case 'gps-ir': { const p = MapView.posicaoGPS(); if (p) MapView.irPara(p.lat, p.lng); break; }
        case 'gps-parar': alternarGPS(); break;
      }
    });

    // Aviso de modo
    $('#aviso').addEventListener('click', (e) => {
      const b = e.target.closest('[data-acao]');
      if (!b) return;
      switch (b.dataset.acao) {
        case 'cancelar-colocar': desarmar(); break;
        case 'usar-gps': usarGPSParaArmado(); break;
        case 'desfazer': MapView.desfazerPonto(); break;
        case 'concluir': if (!MapView.concluirDesenho()) UI.toast('Marque pelo menos 3 pontos para formar a área.', 'erro'); break;
        case 'cancelar-desenho': cancelarDesenho(); break;
        case 'salvar-contorno': terminarContorno(true); break;
        case 'cancelar-contorno': terminarContorno(false); break;
      }
    });

    // Busca
    const busca = $('#busca'), res = $('#busca-resultados');
    busca.addEventListener('input', () => buscar(busca.value));
    busca.addEventListener('focus', () => { if (busca.value) buscar(busca.value); });
    busca.addEventListener('blur', () => setTimeout(() => { res.hidden = true; }, 150));
    busca.addEventListener('keydown', (e) => {
      const primeiro = res.querySelector('[data-r]');
      if (e.key === 'Enter' && primeiro) { e.preventDefault(); escolherResultado(primeiro); }
      if (e.key === 'ArrowDown' && primeiro) { e.preventDefault(); primeiro.focus(); }
      if (e.key === 'Escape') { busca.value = ''; res.hidden = true; busca.blur(); }
    });
    res.addEventListener('mousedown', (e) => e.preventDefault());
    res.addEventListener('click', (e) => { const i = e.target.closest('[data-r]'); if (i) escolherResultado(i); });
    res.addEventListener('keydown', (e) => {
      const i = e.target.closest('[data-r]');
      if (!i) return;
      if (e.key === 'ArrowDown' && i.nextElementSibling) { e.preventDefault(); i.nextElementSibling.focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); (i.previousElementSibling || busca).focus(); }
    });

    // Menu
    const btnMenu = $('#btn-menu'), menu = $('#menu-lista');
    btnMenu.addEventListener('click', (e) => { e.stopPropagation(); if (menu.hidden) abrirMenu(); else fecharMenu(); });
    document.addEventListener('click', (e) => { if (!e.target.closest('#menu')) fecharMenu(); });
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-menu]');
      if (!b) return;
      fecharMenu();
      switch (b.dataset.menu) {
        case 'exportar': exportarBackup(); break;
        case 'importar': $('#input-importar').click(); break;
        case 'planilha': $('#input-planilha').click(); break;
        case 'modelo': baixarModelo(); break;
        case 'exemplos': carregarExemplos(); break;
        case 'sair': sair(); break;
      }
    });
    $('#input-importar').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importarBackup(f); });
    $('#input-planilha').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importarPlanilha(f); });

    $('#legenda').addEventListener('toggle', (e) => { if (e.target.matches('details')) est.legendaAberta = e.target.open; }, true);

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      fecharMenu();
      if (est.modo === 'desenho') cancelarDesenho();
      else if (est.modo === 'contorno') terminarContorno(false);
      else if (est.armado) desarmar();
      else if ($('#painel').classList.contains('aberta')) gaveta(false);
      else if (est.cartao) fecharCartao();
    });
  }

  function atualizarBotaoCamada() {
    const b = $('#btn-camada');
    const sat = MapView.camada() === 'satelite';
    b.innerHTML = `${UI.icone(sat ? 'ruas' : 'satelite', 20)}<small>${sat ? 'Ruas' : 'Satélite'}</small>`;
    b.title = sat ? 'Mudar para mapa de ruas' : 'Mudar para satélite';
  }

  function gaveta(abrir) {
    $('#painel').classList.toggle('aberta', abrir);
    $('#gaveta-fundo').hidden = !abrir;
  }

  /* ================= Painel lateral ================= */
  function renderPainel() {
    const eqs = Store.equipamentos();
    const n = contarPorTipo(eqs);
    const def = eqs.filter((e) => e.status === 'defeito').length;
    const presentes = TIPOS_ORDEM.filter((t) => n[t]);
    const ordem = presentes.concat(TIPOS_ORDEM.filter((t) => !n[t]));
    const predios = Store.predios().slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
    const totSalas = predios.reduce((s, p) => s + p.salas.length, 0);
    const totVist = predios.reduce((s, p) => s + p.salas.filter((x) => x.vistoriadaEm).length, 0);
    const linhaFiltro = (t) => `<li class="${n[t] ? '' : 'vazio'}"><label>
      <input type="checkbox" data-filtro="${t}" ${est.filtros.ocultos.has(t) ? '' : 'checked'}>
      ${UI.pinTipo(t)}<span class="lf-nome">${esc(TIPOS[t].plural)}</span><span class="lf-cont">${n[t] || 0}</span></label></li>`;

    $('#painel').innerHTML = `
      <div class="painel-topo-movel"><strong>Equipamentos</strong>
        <button class="btn-icone" data-acao="fechar-gaveta" aria-label="Fechar">${UI.icone('fechar', 20)}</button></div>

      <div class="resumo">
        <div class="resumo-total"><strong>${eqs.length}</strong><span>${eqs.length === 1 ? 'equipamento' : 'equipamentos'}<br>mapeados</span></div>
        ${def ? `<div class="resumo-defeito">${UI.icone('alerta', 15)} ${def} com defeito</div>` : (eqs.length ? '<div class="resumo-ok">Tudo funcionando</div>' : '')}
      </div>
      ${totSalas ? progresso(totVist, totSalas, 'salas vistoriadas no resort') : ''}
      ${presentes.length ? `<p class="resumo-frase">${presentes.map((t) => `<strong>${n[t]}</strong> ${esc((n[t] === 1 ? TIPOS[t].nome : TIPOS[t].plural).toLowerCase())}`).join(' · ')}</p>` : ''}

      <section class="secao">
        <div class="secao-cab"><h3>Prédios e áreas</h3>
          <button type="button" class="link" data-acao="desenhar">${UI.icone('mais', 14)} Desenhar</button></div>
        ${predios.length ? `<ul class="lista-areas">${predios.map((p) => {
          const s = statsPredio(p);
          return `<li><button type="button" data-predio="${p.id}"><i style="--c:${p.cor}"></i>
            <span>${esc(p.nome)}${p.pontos.length < 3 ? ' <em class="sem-desenho">sem desenho</em>' : ''}</span>
            <small title="Salas vistoriadas">${s.salas ? `${s.vist}/${s.salas} ✓` : ''}</small><b>${s.total}</b></button></li>`;
        }).join('')}</ul>`
        : '<p class="dica">Desenhe o contorno de cada prédio (ex: Recepção, Vila 3, Spa) para cadastrar as salas.</p>'}
      </section>

      <section class="secao">
        <h3>Equipamento externo</h3>
        <p class="dica">Câmeras no jardim, antenas em poste… Toque no tipo e depois no lugar do mapa.</p>
        <div class="grade-tipos">${TIPOS_ORDEM.map((t) => `
          <button type="button" class="btn-tipo${est.armado === t ? ' armado' : ''}" data-armar="${t}" aria-pressed="${est.armado === t}">
            ${UI.pinTipo(t)}<span>${esc(TIPOS[t].nome)}</span></button>`).join('')}
        </div>
      </section>

      <section class="secao">
        <div class="secao-cab"><h3>Mostrar no mapa</h3>
          <button type="button" class="link" data-acao="todos">${est.filtros.ocultos.size ? 'Mostrar todos' : 'Ocultar todos'}</button></div>
        <ul class="lista-filtros">${ordem.map(linhaFiltro).join('')}</ul>
        <p class="dica dica-p">Os números contam todos os equipamentos, inclusive os de dentro das salas.</p>
        <div class="opcoes">
          <label class="chk"><input type="checkbox" data-opcao="defeito" ${est.filtros.somenteDefeito ? 'checked' : ''}> Somente com defeito</label>
          <label class="chk"><input type="checkbox" data-opcao="nomes" ${est.filtros.mostrarNomes ? 'checked' : ''}> Mostrar nomes no mapa</label>
        </div>
      </section>`;
    $('#btn-painel-qtd').textContent = eqs.length;
  }

  function progresso(feito, total, texto) {
    const pct = total ? Math.round((feito / total) * 100) : 0;
    return `<div class="progresso${feito === total && total ? ' completo' : ''}">
      <div class="prog-txt"><span><strong>${feito} de ${total}</strong> ${texto}</span><span>${pct}%</span></div>
      <div class="prog-barra"><i style="width:${pct}%"></i></div></div>`;
  }

  function renderLegenda() {
    const eqs = Store.externos();
    const n = contarPorTipo(eqs);
    const tipos = TIPOS_ORDEM.filter((t) => n[t]);
    const leg = $('#legenda');
    if (!tipos.length && !Store.predios().length) { leg.innerHTML = ''; return; }
    const temDef = eqs.some((e) => e.status === 'defeito');
    leg.innerHTML = `<details class="legenda" ${est.legendaAberta ? 'open' : ''}>
      <summary>Legenda</summary>
      ${tipos.length ? `<ul>${tipos.map((t) => `<li>${UI.pinTipo(t)}<span>${esc(TIPOS[t].nome)}</span></li>`).join('')}</ul>` : ''}
      <div class="leg-status">
        ${temDef ? `<div>${UI.pin({ tipo: tipos[0], status: 'defeito' }, 'p')}<span>Vermelho = com defeito</span></div>` : ''}
        <div><span class="grupo-mini">5</span><span>Grupo: toque para aproximar</span></div>
        <div><span class="leg-predio"></span><span>Prédio: toque para ver as salas</span></div>
      </div>
    </details>`;
  }

  /* ================= Cartão ================= */
  function abrirCartao(c) {
    est.cartao = c;
    MapView.marcarSelecionado(c.tipo === 'eq' ? c.id : null);
    MapView.marcarArea(c.tipo === 'predio' ? c.id : null);
    MapView.renderAreas(Store.predios());
    if (UI.ehCelular()) gaveta(false);
    renderCartao(true);
  }

  function abrirPredio(id, focar = false, extra = {}) {
    abrirCartao({ tipo: 'predio', id, ...extra });
    if (focar) MapView.focarArea(id);
  }

  function fecharCartao() {
    const eraPredio = est.cartao && est.cartao.tipo === 'predio';
    est.cartao = null;
    MapView.marcarSelecionado(null);
    MapView.marcarArea(null);
    if (eraPredio) MapView.renderAreas(Store.predios());
    renderCartao();
  }

  function renderCartao(rolarTopo = false) {
    const el = $('#cartao');
    const c = est.cartao;
    let html = '';
    if (c && c.tipo === 'eq') {
      const eq = Store.equipamento(c.id);
      if (eq && eq.salaId) { est.cartao = { tipo: 'predio', id: eq.predioId, sala: eq.salaId, eq: eq.id }; return renderCartao(rolarTopo); }
      html = cartaoEquipamento(eq);
    } else if (c && c.tipo === 'predio') {
      const p = Store.predio(c.id);
      const s = p && c.sala ? Store.sala(p.id, c.sala) : null;
      if (p && c.sala && !s) { est.cartao = { tipo: 'predio', id: p.id }; return renderCartao(rolarTopo); }
      const eq = s && c.eq ? Store.equipamento(c.eq) : null;
      if (s && c.eq && (!eq || eq.salaId !== s.id)) { est.cartao = { tipo: 'predio', id: p.id, sala: s.id }; return renderCartao(rolarTopo); }
      html = !p ? '' : eq ? cartaoEquipamento(eq) : s ? cartaoSala(p, s) : cartaoPredio(p);
    } else if (c && c.tipo === 'gps') html = cartaoGPS(MapView.posicaoGPS());

    if (!html) {
      if (c && c.tipo !== 'gps') est.cartao = null;
      el.hidden = true;
      document.body.classList.remove('com-cartao', 'cartao-grande');
      return;
    }
    el.innerHTML = html;
    el.hidden = false;
    document.body.classList.add('com-cartao');
    document.body.classList.toggle('cartao-grande', c.tipo === 'predio');
    if (rolarTopo) el.scrollTop = 0;
    // Carrega miniaturas de foto (ficam no IndexedDB)
    el.querySelectorAll('img[data-foto-id]').forEach((img) => {
      Fotos.obter(img.dataset.fotoId).then((url) => {
        if (url) img.src = url; else img.closest('.foto-mini').hidden = true;
      }).catch(() => { img.closest('.foto-mini').hidden = true; });
    });
  }

  function cartaoPredio(p) {
    const s = statsPredio(p);
    const grupos = salasPorAndar(p);
    const tem = p.pontos.length >= 3;
    return `
      <div class="cartao-cab">
        <span class="area-cor" style="--c:${p.cor}">${UI.icone('predio', 22)}</span>
        <div class="cartao-titulo"><span class="cartao-tipo">Prédio / área</span><h2>${esc(p.nome)}</h2></div>
        <button class="btn-icone" data-acao="fechar" aria-label="Fechar">${UI.icone('fechar', 20)}</button>
      </div>
      ${p.observacoes ? `<p class="cartao-obs">${esc(p.observacoes)}</p>` : ''}
      <div class="numeros">
        <div><strong>${s.salas}</strong><span>${s.salas === 1 ? 'sala' : 'salas'}</span></div>
        <div><strong>${s.total}</strong><span>equipamentos</span></div>
        <div class="${s.def ? 'tem-def' : ''}"><strong>${s.def}</strong><span>com defeito</span></div>
      </div>
      ${s.salas ? progresso(s.vist, s.salas, 'salas vistoriadas') : ''}
      ${tem ? '' : `<div class="alerta-box">${UI.icone('area', 18)}<span>Este prédio ainda não foi desenhado no mapa.</span>
        <button class="btn btn-sec btn-p" data-acao="desenhar-predio">Desenhar no mapa</button></div>`}
      <button class="btn btn-pri btn-grande" data-acao="nova-sala">${UI.icone('mais', 18)} Nova sala</button>
      ${grupos.map(([andar, salas]) => `
        <h4 class="andar">${esc(andar || 'Sem andar definido')}</h4>
        <ul class="lista-linhas">${salas.map((sl) => {
          const eqs = Store.daSala(sl.id);
          const d = eqs.filter((e) => e.status === 'defeito').length;
          return `<li><button type="button" data-sala="${sl.id}">
            <span class="sala-ico${sl.vistoriadaEm ? ' ok' : ''}" title="${sl.vistoriadaEm ? 'Vistoriada' : 'Não vistoriada'}">${UI.icone(sl.vistoriadaEm ? 'check' : 'porta', 16)}</span>
            <span class="linha-txt"><strong>${esc(sl.nome)}</strong>
              <small>${UI.plural(eqs.length, 'equipamento', 'equipamentos')}${d ? ` · <b class="txt-def">${d} com defeito</b>` : ''}${sl.responsavel ? ' · ' + esc(sl.responsavel) : ''}</small></span>
            ${UI.icone('seta', 16)}</button></li>`;
        }).join('')}</ul>`).join('')}
      ${!p.salas.length ? '<p class="dica">Nenhuma sala ainda. Toque em <strong>Nova sala</strong> para começar a vistoria deste prédio.</p>' : ''}
      ${s.ext.length ? `<h4 class="andar">Equipamentos externos nesta área</h4>
        <ul class="lista-linhas">${ordenarEqs(s.ext).map((e) => `<li><button type="button" data-eq-ext="${e.id}">${UI.pin(e, 'p')}
          <span class="linha-txt"><strong>${esc(e.nome)}</strong><small>${esc(UI.nomeTipo(e))}${e.local ? ' · ' + esc(e.local) : ''}</small></span>${UI.icone('seta', 16)}</button></li>`).join('')}</ul>` : ''}
      <div class="acoes acoes-sec">
        ${tem ? `<button class="btn btn-sec btn-p" data-acao="ver-predio">${UI.icone('expandir', 15)} Ver no mapa</button>` : ''}
        <button class="btn btn-sec btn-p" data-acao="editar-predio">${UI.icone('editar', 15)} Editar prédio</button>
        ${tem ? `<button class="btn btn-sec btn-p" data-acao="contorno">${UI.icone('area', 15)} Editar contorno</button>` : ''}
        <button class="btn btn-perigo-sec btn-p" data-acao="excluir-predio">${UI.icone('lixeira', 15)} Excluir</button>
      </div>`;
  }

  function cartaoSala(p, s) {
    const eqs = ordenarEqs(Store.daSala(s.id));
    const vist = !!s.vistoriadaEm;
    return `
      <button type="button" class="voltar" data-acao="voltar-predio">${UI.icone('voltar', 16)} ${esc(p.nome)}</button>
      <div class="cartao-cab">
        <span class="sala-ico-g">${UI.icone('porta', 22)}</span>
        <div class="cartao-titulo"><span class="cartao-tipo">${esc(s.andar || 'Sala')}</span><h2>${esc(s.nome)}</h2></div>
        <button class="btn-icone" data-acao="fechar" aria-label="Fechar">${UI.icone('fechar', 20)}</button>
      </div>
      ${s.responsavel ? `<p class="sala-resp">Responsável: <strong>${esc(s.responsavel)}</strong></p>` : ''}
      ${s.observacoes ? `<p class="cartao-obs">${esc(s.observacoes)}</p>` : ''}
      <div class="vistoria${vist ? ' ok' : ''}">
        ${vist
          ? `${UI.icone('check', 18)}<span>Vistoriada em <strong>${UI.dataBR(s.vistoriadaEm)}</strong></span><button type="button" class="link" data-acao="vistoria">Desfazer</button>`
          : `<span>Sala ainda não vistoriada</span><button type="button" class="btn btn-sec btn-p" data-acao="vistoria">${UI.icone('check', 15)} Marcar como vistoriada</button>`}
      </div>
      <button class="btn btn-pri btn-grande" data-acao="add-eq">${UI.icone('mais', 20)} Adicionar equipamento</button>
      ${eqs.length ? `<h4 class="andar">${UI.plural(eqs.length, 'equipamento', 'equipamentos')} nesta sala</h4>
        <ul class="lista-linhas">${eqs.map((e) => `<li><button type="button" data-eq="${e.id}">${UI.pin(e, 'p')}
          <span class="linha-txt"><strong>${esc(e.nome)}</strong><small>${[UI.nomeTipo(e), e.ip, e.posicaoRack, e.patrimonio && 'Pat. ' + e.patrimonio].filter(Boolean).map(esc).join(' · ')}</small></span>
          ${e.temFoto ? `<span class="tem-foto" title="Tem foto">${UI.icone('camera', 15)}</span>` : ''}
          ${e.status !== 'funcionando' ? `<span class="mini-status st-${e.status}">${esc(STATUS[e.status].nome)}</span>` : ''}
          ${UI.icone('seta', 16)}</button></li>`).join('')}</ul>`
        : '<p class="dica">Nenhum equipamento nesta sala ainda.</p>'}
      <div class="acoes acoes-sec">
        <button class="btn btn-sec btn-p" data-acao="editar-sala">${UI.icone('editar', 15)} Editar sala</button>
        <button class="btn btn-perigo-sec btn-p" data-acao="excluir-sala">${UI.icone('lixeira', 15)} Excluir sala</button>
      </div>`;
  }

  function cartaoEquipamento(eq) {
    if (!eq) return '';
    const t = UI.tipoInfo(eq.tipo);
    const interno = !!eq.salaId;
    const p = interno ? Store.predio(eq.predioId) : null;
    const s = interno ? Store.sala(eq.predioId, eq.salaId) : null;
    const ipValido = /^\d{1,3}(\.\d{1,3}){3}$/.test(eq.ip || '');
    const linhas = (interno
      ? [['Prédio', esc(p && p.nome)], ['Andar', esc(s && s.andar)], ['Sala', esc(s && s.nome)]]
      : [['Área', esc(eq.area)], ['Local', esc(eq.local)]]
    ).concat([
      ['Função', esc(eq.funcao)],
      ['Sistema operacional', esc(eq.so)],
      ['No rack', esc([eq.rack, eq.posicaoRack].filter(Boolean).join(' · '))],
      ['Marca', esc(eq.marca)],
      ['Modelo', esc(eq.modelo)],
      ['Endereço IP', eq.ip ? (ipValido ? `<a href="http://${esc(eq.ip)}" target="_blank" rel="noopener" class="mono">${esc(eq.ip)} ${UI.icone('link', 13)}</a>` : `<span class="mono">${esc(eq.ip)}</span>`) : ''],
      ['Endereço MAC', eq.mac ? `<span class="mono">${esc(eq.mac)}</span>` : ''],
      ['Patrimônio', esc(eq.patrimonio)],
      ['Nº de série', eq.serie ? `<span class="mono">${esc(eq.serie)}</span>` : '']
    ]).filter((l) => l[1]);
    return `
      ${interno && s ? `<button type="button" class="voltar" data-acao="voltar-sala">${UI.icone('voltar', 16)} ${esc(s.nome)}</button>` : ''}
      <div class="cartao-cab">
        ${UI.pin(eq, 'g')}
        <div class="cartao-titulo"><span class="cartao-tipo" style="color:${t.cor}">${esc(UI.nomeTipo(eq))}</span><h2>${esc(eq.nome)}</h2></div>
        <button class="btn-icone" data-acao="fechar" aria-label="Fechar">${UI.icone('fechar', 20)}</button>
      </div>
      <span class="badge-status st-${eq.status}">${esc(STATUS[eq.status].nome)}</span>
      ${eq.temFoto ? `<button type="button" class="foto-mini" data-acao="ver-foto" aria-label="Ver foto"><img data-foto-id="${eq.id}" alt="Foto de ${esc(eq.nome)}"></button>` : ''}
      ${linhas.length ? `<dl class="dados">${linhas.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
      ${eq.observacoes ? `<div class="obs"><h4>Observações</h4><p>${esc(eq.observacoes)}</p></div>` : ''}
      ${!interno ? `<p class="coords">${UI.icone('pino', 14)} <span class="mono">${eq.lat.toFixed(6)}, ${eq.lng.toFixed(6)}</span>
        <a href="https://www.google.com/maps/search/?api=1&query=${eq.lat},${eq.lng}" target="_blank" rel="noopener">Abrir no Google Maps</a></p>` : ''}
      <div class="acoes">
        ${!interno ? `<button class="btn btn-sec" data-acao="centralizar">${UI.icone('alvo', 16)} Centralizar</button>` : ''}
        <button class="btn btn-pri" data-acao="editar">${UI.icone('editar', 16)} Editar</button>
        <button class="btn btn-sec" data-acao="duplicar">${UI.icone('copiar', 16)} Duplicar</button>
        <button class="btn btn-perigo-sec" data-acao="excluir">${UI.icone('lixeira', 16)} Excluir</button>
      </div>
      ${!interno ? '<p class="dica dica-arrastar">Dica: para corrigir a posição, arraste o marcador no mapa.</p>' : ''}`;
  }

  function cartaoGPS(p) {
    const ruim = p && p.precisao > 30;
    return `
      <div class="cartao-cab">
        <span class="gps-icone">${UI.icone('gps', 22)}</span>
        <div class="cartao-titulo"><span class="cartao-tipo">Minha localização</span><h2>${p ? 'Você está aqui' : 'Procurando sinal…'}</h2></div>
        <button class="btn-icone" data-acao="fechar" aria-label="Fechar">${UI.icone('fechar', 20)}</button>
      </div>
      ${p ? `<p class="gps-precisao ${ruim ? 'ruim' : 'boa'}">Precisão: <strong>±${p.precisao} m</strong>${ruim ? '<br><small>Sinal fraco. Aguarde alguns segundos, de preferência a céu aberto.</small>' : ''}</p>
        <p class="coords">${UI.icone('pino', 14)} <span class="mono">${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}</span></p>`
      : '<p class="dica">Permita o acesso à localização quando o navegador pedir.</p>'}
      <div class="acoes">
        ${p ? `<button class="btn btn-pri" data-acao="gps-cadastrar">${UI.icone('mais', 16)} Cadastrar equipamento aqui</button>
               <button class="btn btn-sec" data-acao="gps-ir">${UI.icone('alvo', 16)} Centralizar</button>` : ''}
        <button class="btn btn-sec" data-acao="gps-parar">Desligar GPS</button>
      </div>`;
  }

  /* ================= Aviso de modo ================= */
  function aviso(html) { const a = $('#aviso'); a.innerHTML = html; a.hidden = false; }
  function limparAviso() { const a = $('#aviso'); a.hidden = true; a.innerHTML = ''; }

  /* ================= Formulário de equipamento ================= */
  function camposEquipamento({ interno, predioId }) {
    const c = [
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', obrigatorio: true, opcoes: TIPOS_ORDEM.map((t) => [t, TIPOS[t].nome]) },
      { nome: 'nome', rotulo: 'Nome / identificação', obrigatorio: true, maxlength: 80, placeholder: 'Ex: PC-SALA104-01' },
      { nome: 'tipoOutro', rotulo: 'Qual equipamento?', placeholder: 'Ex: TV, Alarme, Interfone', classe: 'campo-outro', largo: true },
      { nome: 'foto', rotulo: 'Foto do equipamento ou da etiqueta', tipo: 'foto', largo: true },
      { nome: 'funcao', rotulo: 'Função do servidor', placeholder: 'Ex: AD, ERP, arquivos, NVR das câmeras', classe: 'campo-servidor', largo: true },
      { nome: 'so', rotulo: 'Sistema operacional', placeholder: 'Ex: Windows Server 2022', classe: 'campo-servidor',
        lista: ['Windows Server 2016', 'Windows Server 2019', 'Windows Server 2022', 'Windows Server 2025', 'Ubuntu Server', 'Debian', 'Red Hat / Rocky Linux', 'VMware ESXi', 'Proxmox VE', 'TrueNAS'] },
      { nome: 'rack', rotulo: 'Rack', placeholder: 'Ex: Rack 1', classe: 'campo-rack' },
      { nome: 'posicaoRack', rotulo: 'Posição no rack (U)', placeholder: 'Ex: U20 ou U20-U21', classe: 'campo-rack' },
      { nome: 'status', rotulo: 'Status', tipo: 'select', grupo: 'mais', opcoes: Object.keys(STATUS).map((s) => [s, STATUS[s].nome]) },
      { nome: 'patrimonio', rotulo: 'Nº de patrimônio', grupo: 'mais' },
      { nome: 'marca', rotulo: 'Marca', grupo: 'mais', placeholder: 'Ex: Dell' },
      { nome: 'modelo', rotulo: 'Modelo', grupo: 'mais', placeholder: 'Ex: OptiPlex 7010' },
      { nome: 'ip', rotulo: 'Endereço IP', grupo: 'mais', placeholder: '10.10.1.20', inputmode: 'decimal' },
      { nome: 'mac', rotulo: 'Endereço MAC', grupo: 'mais', placeholder: 'AA:BB:CC:DD:EE:FF' },
      { nome: 'serie', rotulo: 'Nº de série', grupo: 'mais' }
    ];
    if (interno) {
      const p = Store.predio(predioId);
      const opcoes = p ? salasPorAndar(p).flatMap(([andar, salas]) => salas.map((s) => [s.id, (andar ? andar + ' · ' : '') + s.nome])) : [];
      c.push({ nome: 'salaId', rotulo: 'Sala', tipo: 'select', grupo: 'mais', opcoes, ajuda: 'Troque para mover o equipamento para outra sala deste prédio.' });
    } else {
      const nomes = new Set(Store.predios().map((p) => p.nome));
      Store.externos().forEach((e) => { if (e.area) nomes.add(e.area); });
      c.push(
        { nome: 'area', rotulo: 'Área', grupo: 'mais', placeholder: 'Ex: Piscinas, Estacionamento', lista: Array.from(nomes).sort() },
        { nome: 'local', rotulo: 'Referência do local', grupo: 'mais', placeholder: 'Ex: Poste 4, telhado do bloco B' },
        { nome: 'lat', rotulo: 'Latitude', tipo: 'number', step: 'any', obrigatorio: true, grupo: 'mais', inputmode: 'decimal', classe: 'campo-coord' },
        { nome: 'lng', rotulo: 'Longitude', tipo: 'number', step: 'any', obrigatorio: true, grupo: 'mais', inputmode: 'decimal', classe: 'campo-coord' }
      );
    }
    c.push({ nome: 'observacoes', rotulo: 'Observações', tipo: 'textarea', grupo: 'mais', largo: true });
    return c;
  }

  /* Retorna os dados prontos (lat/lng numéricos) ou null. "foto" e "_botao" vêm junto. */
  async function formEquipamento(valores, op) {
    const v = await UI.formulario({
      titulo: op.titulo, valores, campos: camposEquipamento(op),
      textoOk: valores.id ? 'Salvar' : (op.textoOk || 'Salvar'),
      botoes: op.botoes || [], maisAberto: !!op.maisAberto,
      fotoAtual: valores.id && valores.temFoto ? Fotos.obter(valores.id) : null,
      aoRenderizar: (f) => {
        const tipo = f.elements.tipo, outro = f.elements.tipoOutro;
        const sync = () => {
          const e = tipo.value === 'outro'; outro.closest('.campo').hidden = !e; outro.required = e;
          // Campos de servidor e de rack só aparecem para os tipos que ficam no CPD
          const srv = tipo.value === 'servidor', rk = ['servidor', 'switch', 'nobreak', 'outro'].includes(tipo.value);
          ['funcao', 'so'].forEach((n) => { f.elements[n].closest('.campo').hidden = !srv; });
          ['rack', 'posicaoRack'].forEach((n) => { f.elements[n].closest('.campo').hidden = !rk; });
        };
        tipo.addEventListener('change', sync);
        sync();
        // Ao trocar o tipo num cadastro novo, troca o prefixo do nome sugerido (PC-… → CAM-…)
        if (!valores.id && op.sugerir) {
          let sugerido = f.elements.nome.value;
          tipo.addEventListener('change', () => {
            if (f.elements.nome.value === sugerido) { sugerido = op.sugerir(tipo.value); f.elements.nome.value = sugerido; }
          });
        }
        f.elements.mac.addEventListener('blur', () => { f.elements.mac.value = f.elements.mac.value.toUpperCase(); });
      }
    });
    if (!v) return null;
    if (v.tipo !== 'outro') v.tipoOutro = '';
    if (v.tipo !== 'servidor') { v.funcao = ''; v.so = ''; }
    if (!['servidor', 'switch', 'nobreak', 'outro'].includes(v.tipo)) { v.rack = ''; v.posicaoRack = ''; }
    if (!op.interno) {
      const lat = Number(v.lat), lng = Number(v.lng);
      if (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) { UI.toast('Latitude ou longitude inválida.', 'erro'); return null; }
      v.lat = lat; v.lng = lng;
    }
    return v;
  }

  async function aplicarFoto(id, valor) {
    if (valor === '__manter__' || valor === undefined) return;
    try {
      if (valor) { await Fotos.salvar(id, valor); Store.salvarEquipamento({ id, temFoto: true }); }
      else {
        await Fotos.excluir(id);
        const e = Store.equipamento(id);
        if (e && e.temFoto) Store.salvarEquipamento({ id, temFoto: false });
      }
    } catch (e) { UI.toast('Não foi possível salvar a foto: ' + (e.message || e), 'erro', 6000); }
  }

  async function verFoto(id) {
    const eq = Store.equipamento(id);
    try {
      const url = await Fotos.obter(id);
      if (url) UI.verFoto(url, eq ? eq.nome : 'Foto');
      else UI.toast('Foto não encontrada neste aparelho.', 'erro');
    } catch (e) { UI.toast('Não foi possível abrir a foto.', 'erro'); }
  }

  /* Nome sugerido: PC-SALA104-01, CAM-RACKTI-02… */
  function sugerirNome(tipo, sala) {
    let token = '';
    if (sala) {
      const palavras = chave(sala.nome).toUpperCase().split(/[^A-Z0-9]+/).filter((w) => w && !/^(DE|DA|DO|DAS|DOS|E)$/.test(w));
      for (const w of palavras) { if ((token + w).length > 12) break; token += w; }
      if (!token && palavras[0]) token = palavras[0].slice(0, 12);
    }
    const base = TIPOS[tipo].prefixo + '-' + (token ? token + '-' : '');
    const usados = new Set(Store.equipamentos().map((e) => chave(e.nome)));
    let n = 1, nome;
    do { nome = base + String(n).padStart(2, '0'); n++; } while (usados.has(chave(nome)));
    return nome;
  }

  /* ================= Equipamentos externos (no mapa) ================= */
  function armarTipo(tipo) {
    if (est.modo) return;
    est.armado = tipo;
    MapView.armar(tipo);
    aviso(`${UI.pinTipo(tipo)}<span class="aviso-texto">Toque no mapa onde fica: <strong>${esc(TIPOS[tipo].nome)}</strong></span>
      <span class="aviso-botoes">
        <button class="btn btn-sec btn-p" data-acao="usar-gps">${UI.icone('gps', 15)} Onde estou</button>
        <button class="btn btn-sec btn-p" data-acao="cancelar-colocar">Cancelar</button>
      </span>`);
    renderPainel();
    if (UI.ehCelular()) gaveta(false);
  }

  function desarmar() {
    est.armado = null;
    MapView.desarmar();
    limparAviso();
    renderPainel();
  }

  async function colocar(tipo, lat, lng) {
    desarmar();
    const dentroDe = Store.predios().find((p) => p.pontos.length >= 3 && MapView.dentro(lat, lng, p.pontos));
    const v = await formEquipamento(
      { tipo, status: 'funcionando', lat, lng, area: dentroDe ? dentroDe.nome.replace(/\s*\(exemplo\)$/i, '') : '', nome: sugerirNome(tipo, null) },
      { titulo: 'Novo equipamento externo', interno: false, textoOk: 'Adicionar ao mapa', sugerir: (t) => sugerirNome(t, null) }
    );
    if (!v) return;
    const { foto, _botao, ...dados } = v;
    const id = Store.salvarEquipamento({ ...dados, predioId: null, salaId: null });
    if (!id) return;
    await aplicarFoto(id, foto);
    est.filtros.ocultos.delete(v.tipo);
    if (est.filtros.somenteDefeito && v.status !== 'defeito') est.filtros.somenteDefeito = false;
    est.cartao = { tipo: 'eq', id };
    MapView.marcarSelecionado(id);
    atualizar();
    UI.toast('Equipamento adicionado ao mapa.', 'sucesso');
  }

  /* ================= Equipamentos em sala ================= */
  async function adicionarNaSala(pid, sid, tipo = 'computador') {
    const s = Store.sala(pid, sid);
    if (!s) return;
    const v = await formEquipamento(
      { tipo, status: 'funcionando', nome: sugerirNome(tipo, s), salaId: sid },
      {
        titulo: `Adicionar em ${s.nome}`, interno: true, predioId: pid, textoOk: 'Salvar',
        botoes: [{ texto: 'Salvar e adicionar outro', valor: 'outro' }],
        sugerir: (t) => sugerirNome(t, s)
      }
    );
    if (!v) return;
    const { foto, _botao, ...dados } = v;
    const salaFinal = dados.salaId || sid;
    const id = Store.salvarEquipamento({ ...dados, predioId: pid, salaId: salaFinal, lat: null, lng: null });
    if (!id) return;
    await aplicarFoto(id, foto);
    UI.toast(`${v.nome} adicionado.`, 'sucesso', 1800);
    est.cartao = { tipo: 'predio', id: pid, sala: salaFinal };
    atualizar();
    if (_botao === 'outro') adicionarNaSala(pid, salaFinal, v.tipo);
  }

  async function editarEquipamento(id) {
    const eq = Store.equipamento(id);
    if (!eq) return;
    const interno = !!eq.salaId;
    const v = await formEquipamento(eq, { titulo: 'Editar equipamento', interno, predioId: eq.predioId, maisAberto: true });
    if (!v) return;
    const { foto, _botao, ...dados } = v;
    if (Store.salvarEquipamento({ id, ...dados })) {
      await aplicarFoto(id, foto);
      est.filtros.ocultos.delete(v.tipo);
      UI.toast('Alterações salvas.', 'sucesso');
      if (interno && est.cartao && est.cartao.tipo === 'predio') est.cartao = { tipo: 'predio', id: eq.predioId, sala: dados.salaId || eq.salaId, eq: id };
    }
    atualizar();
  }

  async function duplicar(id) {
    const eq = Store.equipamento(id);
    if (!eq) return;
    const v = await UI.formulario({
      titulo: `Duplicar ${eq.nome}`, textoOk: 'Criar cópias', valores: { qtd: 1 },
      topo: `<p class="dica">As cópias recebem nomes em sequência e os mesmos dados (tipo, marca, modelo, status${eq.salaId ? ', sala' : ''}).
        <strong>IP, MAC, patrimônio, série e foto ficam em branco</strong>, porque são únicos de cada equipamento.</p>`,
      campos: [{ nome: 'qtd', rotulo: 'Quantas cópias?', tipo: 'number', step: '1', inputmode: 'numeric', obrigatorio: true, largo: true }]
    });
    if (!v) return;
    const qtd = Math.round(Number(v.qtd));
    if (!(qtd >= 1 && qtd <= 100)) { UI.toast('Informe um número entre 1 e 100.', 'erro'); return; }
    const novos = Store.duplicarEquipamento(id, qtd);
    if (!novos.length) return;
    UI.toast(qtd === 1 ? `Cópia criada: ${novos[0].nome}` : `${qtd} cópias criadas: ${novos[0].nome} a ${novos[novos.length - 1].nome}`, 'sucesso', 4000);
    if (eq.salaId) est.cartao = { tipo: 'predio', id: eq.predioId, sala: eq.salaId };
    atualizar();
  }

  async function excluirEquipamento(id) {
    const eq = Store.equipamento(id);
    if (!eq) return;
    const ok = await UI.confirmar(`Excluir <strong>${esc(eq.nome)}</strong> (${esc(UI.nomeTipo(eq))})?<br>Esta ação não pode ser desfeita.`);
    if (!ok || !Store.excluirEquipamento(id)) return;
    Fotos.excluir(id);
    est.cartao = eq.salaId ? { tipo: 'predio', id: eq.predioId, sala: eq.salaId } : null;
    UI.toast('Equipamento excluído.');
    atualizar();
  }

  /* ================= Prédios e salas ================= */
  const camposPredio = () => [
    { nome: 'nome', rotulo: 'Nome do prédio / área', obrigatorio: true, largo: true, placeholder: 'Ex: Recepção, Vila 3, Centro Esportivo, Spa', maxlength: 60 },
    { nome: 'cor', rotulo: 'Cor no mapa', tipo: 'cores', largo: true, opcoes: CORES_AREA },
    { nome: 'observacoes', rotulo: 'Observações', tipo: 'textarea', largo: true }
  ];

  function camposSala(pid) {
    const p = Store.predio(pid);
    const andares = new Set(['Subsolo', 'Térreo', '1º andar', '2º andar', '3º andar']);
    if (p) p.salas.forEach((s) => { if (s.andar) andares.add(s.andar); });
    return [
      { nome: 'nome', rotulo: 'Nome da sala', obrigatorio: true, largo: true, placeholder: 'Ex: Sala 104, Rack TI, Cozinha', maxlength: 60 },
      { nome: 'andar', rotulo: 'Andar', placeholder: 'Ex: Térreo', lista: Array.from(andares) },
      { nome: 'responsavel', rotulo: 'Responsável', placeholder: 'Ex: Governança' },
      { nome: 'observacoes', rotulo: 'Observações', tipo: 'textarea', largo: true }
    ];
  }

  function desenharArea(predioId) {
    if (est.modo === 'desenho') return;
    if (est.modo === 'contorno') terminarContorno(false);
    if (est.armado) desarmar();
    est.desenhoPara = predioId;
    if (!predioId) fecharCartao(); else $('#cartao').hidden = true;
    if (!MapView.iniciarDesenho()) { UI.toast('A ferramenta de desenho não carregou. Verifique a internet.', 'erro'); renderCartao(); return; }
    est.modo = 'desenho';
    document.body.classList.add('desenhando');
    const p = predioId && Store.predio(predioId);
    aviso(`<span class="aviso-icone">${UI.icone('area', 18)}</span>
      <span class="aviso-texto">${p ? `Contorno de <strong>${esc(p.nome)}</strong>: t` : 'T'}oque nos <strong>cantos do prédio</strong>, um por um. Para fechar, toque no 1º ponto ou em Concluir.</span>
      <span class="aviso-botoes">
        <button class="btn btn-sec btn-p" data-acao="desfazer">Desfazer ponto</button>
        <button class="btn btn-sec btn-p" data-acao="cancelar-desenho">Cancelar</button>
        <button class="btn btn-pri btn-p" data-acao="concluir">${UI.icone('check', 15)} Concluir</button>
      </span>`);
  }

  function sairModo() {
    est.modo = null;
    document.body.classList.remove('desenhando');
    limparAviso();
  }

  function cancelarDesenho() {
    MapView.cancelarDesenho();
    sairModo();
    est.desenhoPara = null;
    atualizar();
  }

  async function novaArea(pontos) {
    sairModo();
    const alvo = est.desenhoPara;
    est.desenhoPara = null;
    if (alvo && Store.predio(alvo)) {
      if (Store.salvarPredio({ id: alvo, pontos })) UI.toast('Contorno do prédio salvo.', 'sucesso');
      abrirPredio(alvo);
      atualizar();
      return;
    }
    MapView.renderAreas(Store.predios());
    const v = await UI.formulario({ titulo: 'Novo prédio / área', campos: camposPredio(), valores: { cor: CORES_AREA[Store.predios().length % CORES_AREA.length][0] }, textoOk: 'Criar' });
    if (!v) { UI.toast('Desenho descartado.'); return; }
    const { _botao, ...dados } = v;
    const id = Store.salvarPredio({ ...dados, pontos, salas: [] });
    if (!id) return;
    UI.toast('Prédio criado. Agora cadastre as salas.', 'sucesso', 4000);
    abrirPredio(id);
    atualizar();
  }

  async function editarPredio(id) {
    const p = Store.predio(id);
    if (!p) return;
    const v = await UI.formulario({ titulo: 'Editar prédio / área', campos: camposPredio(), valores: p, textoOk: 'Salvar' });
    if (!v) return;
    const { _botao, ...dados } = v;
    if (Store.salvarPredio({ id, ...dados })) UI.toast('Prédio atualizado.', 'sucesso');
    atualizar();
  }

  function editarContorno(id) {
    if (!MapView.editarContorno(id)) { UI.toast('A ferramenta de edição não carregou.', 'erro'); return; }
    est.modo = 'contorno';
    document.body.classList.add('desenhando');
    $('#cartao').hidden = true;
    aviso(`<span class="aviso-icone">${UI.icone('area', 18)}</span>
      <span class="aviso-texto">Arraste os <strong>pontos brancos</strong> para ajustar o contorno.</span>
      <span class="aviso-botoes">
        <button class="btn btn-sec btn-p" data-acao="cancelar-contorno">Cancelar</button>
        <button class="btn btn-pri btn-p" data-acao="salvar-contorno">${UI.icone('check', 15)} Salvar</button>
      </span>`);
  }

  function terminarContorno(salvar) {
    const r = MapView.terminarEdicao(salvar);
    sairModo();
    if (r && r.pontos.length >= 3 && Store.salvarPredio({ id: r.id, pontos: r.pontos })) UI.toast('Contorno salvo.', 'sucesso');
    atualizar();
  }

  async function excluirPredio(id) {
    const p = Store.predio(id);
    if (!p) return;
    const n = Store.doPredio(id).length;
    const ok = await UI.confirmar(`Excluir <strong>${esc(p.nome)}</strong>?<br>Isso apaga ${UI.plural(p.salas.length, 'sala', 'salas')} e ${UI.plural(n, 'equipamento', 'equipamentos')} cadastrados nelas.
      Equipamentos externos (no mapa) não são apagados.`);
    if (!ok) return;
    const ids = Store.excluirPredio(id);
    if (!ids) return;
    Fotos.excluirVarias(ids);
    est.cartao = null;
    MapView.marcarArea(null);
    UI.toast('Prédio excluído.');
    atualizar();
  }

  async function novaSala(pid) {
    const v = await UI.formulario({ titulo: 'Nova sala', campos: camposSala(pid), valores: {}, textoOk: 'Criar sala' });
    if (!v) return;
    const { _botao, ...dados } = v;
    const sid = Store.salvarSala(pid, dados);
    if (!sid) return;
    UI.toast('Sala criada.', 'sucesso');
    est.cartao = { tipo: 'predio', id: pid, sala: sid };
    atualizar();
    renderCartao(true);
  }

  async function editarSala(pid, sid) {
    const s = Store.sala(pid, sid);
    if (!s) return;
    const v = await UI.formulario({ titulo: 'Editar sala', campos: camposSala(pid), valores: s, textoOk: 'Salvar' });
    if (!v) return;
    const { _botao, ...dados } = v;
    if (Store.salvarSala(pid, { id: sid, ...dados })) UI.toast('Sala atualizada.', 'sucesso');
    atualizar();
  }

  async function excluirSala(pid, sid) {
    const s = Store.sala(pid, sid);
    if (!s) return;
    const n = Store.daSala(sid).length;
    const ok = await UI.confirmar(`Excluir a sala <strong>${esc(s.nome)}</strong>?${n ? `<br>Os ${UI.plural(n, 'equipamento', 'equipamentos')} dela também serão apagados.` : ''}`);
    if (!ok) return;
    const ids = Store.excluirSala(pid, sid);
    if (!ids) return;
    Fotos.excluirVarias(ids);
    est.cartao = { tipo: 'predio', id: pid };
    UI.toast('Sala excluída.');
    atualizar();
  }

  function alternarVistoria(pid, sid) {
    const s = Store.sala(pid, sid);
    if (!s) return;
    const marcar = !s.vistoriadaEm;
    if (Store.marcarVistoria(pid, sid, marcar)) UI.toast(marcar ? `${s.nome} marcada como vistoriada.` : 'Vistoria desfeita.', marcar ? 'sucesso' : 'info');
    atualizar();
  }

  /* ================= GPS ================= */
  function alternarGPS() {
    const btn = $('#btn-gps');
    if (MapView.gpsAtivo()) {
      MapView.pararGPS();
      btn.classList.remove('ativo');
      if (est.cartao && est.cartao.tipo === 'gps') fecharCartao();
      UI.toast('GPS desligado.');
      return;
    }
    if (!('geolocation' in navigator)) { UI.toast('Este aparelho não oferece localização.', 'erro'); return; }
    if (!window.isSecureContext) { UI.toast('O GPS só funciona em sites https:// (como na Vercel) ou em localhost.', 'erro', 6000); return; }
    btn.classList.add('ativo');
    MapView.iniciarGPS();
    abrirCartao({ tipo: 'gps' });
  }

  function erroGPS(e) {
    $('#btn-gps').classList.remove('ativo');
    if (est.cartao && est.cartao.tipo === 'gps') fecharCartao();
    UI.toast(e && e.code === 1
      ? 'Permissão de localização negada. Libere a localização para este site nas configurações do navegador.'
      : 'Não foi possível obter sua localização. Tente novamente a céu aberto.', 'erro', 6000);
  }

  async function cadastrarAqui() {
    const p = MapView.posicaoGPS();
    if (!p) return;
    const tipo = await UI.escolherTipo();
    if (tipo) colocar(tipo, p.lat, p.lng);
  }

  function usarGPSParaArmado() {
    const tipo = est.armado;
    const p = MapView.posicaoGPS();
    if (p) { colocar(tipo, p.lat, p.lng); return; }
    if (!MapView.gpsAtivo()) alternarGPS();
    UI.toast('Buscando sua localização… toque em “Onde estou” de novo em alguns segundos.', 'info', 4500);
  }

  /* ================= Busca ================= */
  function buscar(texto) {
    const res = $('#busca-resultados');
    const termo = UI.norm(texto).trim();
    if (!termo) { res.hidden = true; return; }
    const tem = (v) => UI.norm(v).includes(termo);
    const predios = Store.predios().filter((p) => tem(p.nome)).slice(0, 3);
    const salas = [];
    Store.predios().forEach((p) => p.salas.forEach((s) => { if (tem(s.nome) || tem(s.responsavel)) salas.push([p, s]); }));
    const eqs = Store.equipamentos()
      .filter((e) => [e.nome, e.ip, e.patrimonio, e.mac, e.serie, e.area, e.local, e.marca, e.modelo, e.funcao, e.so, e.rack, UI.nomeTipo(e)].some(tem))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
      .slice(0, 8);
    const onde = (e) => {
      if (!e.salaId) return e.area || 'Externo';
      const p = Store.predio(e.predioId), s = Store.sala(e.predioId, e.salaId);
      return [p && p.nome, s && s.nome].filter(Boolean).join(' › ');
    };
    const html =
      predios.map((p) => `<button type="button" class="resultado" data-r="predio" data-id="${p.id}">
        <span class="area-cor area-cor-p" style="--c:${p.cor}">${UI.icone('predio', 14)}</span>
        <span><strong>${esc(p.nome)}</strong><small>Prédio · ${esc(resumoPredio(p))}</small></span></button>`).join('') +
      salas.slice(0, 4).map(([p, s]) => `<button type="button" class="resultado" data-r="sala" data-id="${s.id}" data-pid="${p.id}">
        <span class="sala-ico">${UI.icone('porta', 14)}</span>
        <span><strong>${esc(s.nome)}</strong><small>Sala · ${esc(p.nome)}${s.andar ? ' · ' + esc(s.andar) : ''}</small></span></button>`).join('') +
      eqs.map((e) => `<button type="button" class="resultado" data-r="eq" data-id="${e.id}">${UI.pin(e, 'p')}
        <span><strong>${esc(e.nome)}</strong><small>${[UI.nomeTipo(e), e.ip, e.patrimonio && 'Pat. ' + e.patrimonio, onde(e)].filter(Boolean).map(esc).join(' · ')}</small></span></button>`).join('');
    res.innerHTML = html || '<div class="sem-resultado">Nada encontrado.</div>';
    res.hidden = false;
  }

  function escolherResultado(el) {
    const id = el.dataset.id;
    const busca = $('#busca');
    $('#busca-resultados').hidden = true;
    busca.blur();
    if (el.dataset.r === 'predio') {
      busca.value = (Store.predio(id) || {}).nome || '';
      abrirPredio(id, true);
      return;
    }
    if (el.dataset.r === 'sala') {
      const s = Store.sala(el.dataset.pid, id);
      busca.value = s ? s.nome : '';
      abrirPredio(el.dataset.pid, true, { sala: id });
      return;
    }
    const eq = Store.equipamento(id);
    if (!eq) return;
    busca.value = eq.nome;
    if (eq.salaId) { abrirPredio(eq.predioId, true, { sala: eq.salaId, eq: eq.id }); return; }
    if (est.filtros.ocultos.has(eq.tipo) || (est.filtros.somenteDefeito && eq.status !== 'defeito')) {
      est.filtros.ocultos.delete(eq.tipo);
      if (eq.status !== 'defeito') est.filtros.somenteDefeito = false;
    }
    est.cartao = { tipo: 'eq', id };
    MapView.marcarSelecionado(id);
    atualizar();
    MapView.focar(id);
  }

  /* ================= Planilha (CSV) ================= */
  const COLUNAS = ['predio', 'andar', 'sala', 'tipo', 'nome', 'marca', 'modelo', 'ip', 'mac', 'patrimonio', 'status', 'observacoes', 'funcao', 'so', 'rack', 'posicao_rack'];
  const MAPA_TIPOS = [
    [/^(servidor|server|srv\b|storage|nas\b|nvr\b|dvr\b|host\b|hypervisor)/, 'servidor'],
    [/^(computador|pc|desktop|micro|cpu|estacao|all ?in ?one|notebook|laptop)/, 'computador'],
    [/^(impressora|multifuncional|printer)/, 'impressora'],
    [/(antena|access ?point|^ap\b|wi-?fi|wireless)/, 'antena'],
    [/^(camera|cftv|cam\b)/, 'camera'],
    [/^catraca/, 'catraca'],
    [/(relogio|^ponto|^rep\b)/, 'relogio'],
    [/(switch|rack)/, 'switch'],
    [/(nobreak|no-break|ups)/, 'nobreak'],
    [/^outro/, 'outro']
  ];
  function tipoDe(txt) {
    const k = chave(txt);
    if (!k) return null;
    for (const [re, t] of MAPA_TIPOS) if (re.test(k)) return { tipo: t, tipoOutro: '' };
    return { tipo: 'outro', tipoOutro: String(txt).trim() };
  }
  function statusDe(txt) {
    const k = chave(txt);
    if (/defeit|quebrad|avaria|ruim|problema/.test(k)) return 'defeito';
    if (/desativ|inativ|desligad|fora de uso|baixad/.test(k)) return 'desativado';
    return 'funcionando';
  }

  function baixarModelo() {
    UI.baixar('modelo-importacao-jp-mapa.csv', '﻿' + COLUNAS.join(';') + '\r\n', 'text/csv;charset=utf-8');
    UI.toast('Modelo baixado. Preencha no Excel e salve como CSV.', 'sucesso', 4000);
  }

  async function importarPlanilha(arquivo) {
    let linhas;
    try { linhas = UI.parseCSV(await UI.lerTextoArquivo(arquivo)); }
    catch (e) { UI.toast('Não foi possível ler a planilha.', 'erro'); return; }
    if (linhas.length < 2) { UI.toast('A planilha está vazia. Preencha pelo menos uma linha abaixo do cabeçalho.', 'erro', 5000); return; }
    const cab = linhas[0].map((h) => chave(h).replace(/[^a-z]/g, ''));
    const idx = {};
    COLUNAS.forEach((c) => { idx[c] = cab.indexOf(c.replace(/[^a-z]/g, '')); });
    if (idx.so < 0) idx.so = cab.indexOf('sistemaoperacional');
    const faltam = ['predio', 'tipo', 'nome'].filter((c) => idx[c] < 0);
    if (faltam.length) { UI.toast(`Colunas obrigatórias não encontradas: ${faltam.join(', ')}. Use o modelo de planilha.`, 'erro', 7000); return; }

    const registros = [], erros = [];
    linhas.slice(1).forEach((l, i) => {
      const val = (c) => (idx[c] >= 0 ? String(l[idx[c]] == null ? '' : l[idx[c]]).trim() : '');
      const n = i + 2;
      if (!val('predio')) { erros.push(`Linha ${n}: falta o prédio`); return; }
      if (!val('nome')) { erros.push(`Linha ${n}: falta o nome`); return; }
      const t = tipoDe(val('tipo'));
      if (!t) { erros.push(`Linha ${n}: falta o tipo`); return; }
      registros.push({
        predio: val('predio'), andar: val('andar'), sala: val('sala'), ...t, nome: val('nome'),
        marca: val('marca'), modelo: val('modelo'), ip: val('ip'), mac: val('mac').toUpperCase(),
        patrimonio: val('patrimonio'), status: statusDe(val('status')), observacoes: val('observacoes'),
        funcao: val('funcao'), so: val('so'), rack: val('rack'), posicaoRack: val('posicao_rack')
      });
    });
    if (!registros.length) { UI.toast('Nenhuma linha válida na planilha. ' + (erros[0] || ''), 'erro', 6000); return; }

    const existentes = new Set(Store.predios().map((p) => chave(p.nome)));
    const prediosNovos = new Set(registros.map((r) => chave(r.predio)).filter((k) => !existentes.has(k)));
    const outros = registros.filter((r) => r.tipo === 'outro' && r.tipoOutro).length;
    const ok = await UI.escolher({
      titulo: 'Importar planilha',
      msg: `<strong>${UI.plural(registros.length, 'equipamento', 'equipamentos')}</strong> prontos para importar.<br>
        ${prediosNovos.size ? `${UI.plural(prediosNovos.size, 'prédio novo será criado', 'prédios novos serão criados')} (sem desenho no mapa: desenhe depois).<br>` : ''}
        ${outros ? `${UI.plural(outros, 'equipamento com tipo não reconhecido entrará', 'equipamentos com tipo não reconhecido entrarão')} como “Outro”.<br>` : ''}
        Salas que ainda não existem são criadas automaticamente. Equipamentos com o mesmo nome na mesma sala são ignorados.
        ${erros.length ? `<br><br><span class="txt-def">${UI.plural(erros.length, 'linha ignorada', 'linhas ignoradas')}:</span><br><small>${erros.slice(0, 6).map(esc).join('<br>')}${erros.length > 6 ? '<br>…' : ''}</small>` : ''}`,
      opcoes: [{ valor: 'ok', texto: 'Importar', classe: 'btn-pri' }]
    });
    if (ok !== 'ok') return;
    const r = Store.aplicarPlanilha(registros);
    if (!r) return;
    UI.toast(`Importado: ${UI.plural(r.equipamentos, 'equipamento', 'equipamentos')}, ${UI.plural(r.salas, 'sala nova', 'salas novas')}, ${UI.plural(r.predios, 'prédio novo', 'prédios novos')}${r.ignorados ? ` (${r.ignorados} já existiam)` : ''}.`, 'sucesso', 6000);
    atualizar();
  }

  /* ================= Menu, backup e exemplos ================= */
  async function abrirMenu() {
    const mb = Store.uso() / (1024 * 1024);
    const pct = Math.min(100, (mb / 5) * 100);
    const salas = Store.predios().reduce((s, p) => s + p.salas.length, 0);
    $('#uso').innerHTML = `<div class="uso-barra${pct > 80 ? ' cheia' : ''}"><i style="width:${Math.max(2, pct).toFixed(0)}%"></i></div>
      <small>${UI.plural(Store.equipamentos().length, 'equipamento', 'equipamentos')} · ${UI.plural(Store.predios().length, 'prédio', 'prédios')} · ${UI.plural(salas, 'sala', 'salas')}<br>
      Dados: ${mb.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} MB de ~5 MB<span id="uso-fotos"></span></small>`;
    $('#menu-lista').hidden = false;
    $('#btn-menu').setAttribute('aria-expanded', 'true');
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const e = await navigator.storage.estimate();
        const alvo = $('#uso-fotos');
        if (alvo) alvo.textContent = ` · Fotos e cache: ${((e.usage || 0) / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
      }
    } catch (e) { /* ok */ }
  }
  function fecharMenu() {
    const m = $('#menu-lista');
    if (m) m.hidden = true;
    const b = $('#btn-menu');
    if (b) b.setAttribute('aria-expanded', 'false');
  }

  async function exportarBackup() {
    if (!Store.equipamentos().length && !Store.predios().length) { UI.toast('Ainda não há dados para exportar.', 'erro'); return; }
    let fotos = {};
    try { fotos = await Fotos.todas(); } catch (e) { UI.toast('Aviso: as fotos não puderam ser incluídas no backup.', 'erro', 5000); }
    const d = new Date();
    const data = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    UI.baixar(`jp-mapa-costao-backup-${data}.json`, Store.exportar(fotos), 'application/json');
    const nf = Object.keys(fotos).length;
    UI.toast(`Backup baixado${nf ? ` (com ${UI.plural(nf, 'foto', 'fotos')})` : ''}. Guarde o arquivo em local seguro.`, 'sucesso', 4000);
  }

  async function importarBackup(arquivo) {
    let prev;
    try { prev = Store.lerBackup(await arquivo.text()); }
    catch (e) { UI.toast(e.message || 'Não foi possível ler o arquivo.', 'erro', 5000); return; }
    const nf = Object.keys(prev.fotos).length;
    const salas = prev.predios.reduce((s, p) => s + p.salas.length, 0);
    const modo = await UI.escolher({
      titulo: 'Importar backup',
      msg: `O arquivo tem <strong>${UI.plural(prev.equipamentos.length, 'equipamento', 'equipamentos')}</strong>, <strong>${UI.plural(prev.predios.length, 'prédio', 'prédios')}</strong>, ${UI.plural(salas, 'sala', 'salas')} e ${UI.plural(nf, 'foto', 'fotos')}.<br><br>
        <strong>Juntar</strong>: adiciona o que é novo e atualiza o que já existe.<br>
        <strong>Substituir</strong>: apaga tudo deste aparelho e deixa só o que está no arquivo.`,
      opcoes: [{ valor: 'substituir', texto: 'Substituir tudo', classe: 'btn-perigo-sec' }, { valor: 'juntar', texto: 'Juntar', classe: 'btn-pri' }]
    });
    if (!modo) return;
    if (modo === 'substituir' && !(await UI.confirmar('Todos os dados atuais deste aparelho serão trocados pelos do arquivo. Deseja continuar?', { titulo: 'Substituir tudo?', textoOk: 'Substituir' }))) return;
    if (!Store.importar(prev, modo)) return;
    try {
      if (modo === 'substituir') await Fotos.limpar();
      for (const [id, url] of Object.entries(prev.fotos)) await Fotos.salvar(id, url);
    } catch (e) { UI.toast('Dados importados, mas algumas fotos não puderam ser salvas.', 'erro', 6000); }
    est.cartao = null;
    UI.toast(`Importado: ${UI.plural(prev.equipamentos.length, 'equipamento', 'equipamentos')} e ${UI.plural(prev.predios.length, 'prédio', 'prédios')}.`, 'sucesso');
    atualizar();
  }

  function carregarExemplos() {
    if (Store.carregarExemplos()) {
      UI.toast('Exemplos adicionados: 2 prédios com salas e 10 equipamentos.', 'sucesso', 4000);
      atualizar();
      MapView.inicio();
    }
  }

  function boasVindas() {
    let visto = false;
    try { visto = localStorage.getItem(K_BEMVINDO) === '1'; } catch (e) { /* ok */ }
    if (visto || Store.equipamentos().length || Store.predios().length) return;
    try { localStorage.setItem(K_BEMVINDO, '1'); } catch (e) { /* ok */ }
    const m = UI.modal({
      titulo: 'Bem-vindo ao JP Mapa', classe: 'modal-p',
      corpo: `<div class="bem-vindo">
        <p>Mapa de satélite do <strong>Costão do Santinho</strong>. Como organizar:</p>
        <ol>
          <li><strong>Desenhe cada prédio</strong> no mapa (botão de área, à direita).</li>
          <li>Toque no prédio e cadastre as <strong>salas</strong>.</li>
          <li>Dentro da sala, toque em <strong>+ Adicionar equipamento</strong>.</li>
          <li>Câmeras, antenas e itens externos: escolha o tipo e toque no <strong>lugar do mapa</strong>.</li>
        </ol>
        <p class="dica">Quer ver como fica? Carregue os exemplos (pode apagar depois).</p></div>`,
      rodape: `<button class="btn btn-sec" data-b="zero">Começar do zero</button>
               <button class="btn btn-pri" data-b="exemplos">${UI.icone('estrela', 16)} Carregar exemplos</button>`
    });
    m.el.querySelector('[data-b=zero]').onclick = () => m.fechar();
    m.el.querySelector('[data-b=exemplos]').onclick = () => { m.fechar(); carregarExemplos(); };
  }

  function init() {
    if (sessaoValida()) iniciarApp();
    else telaSenha();
  }

  return { init };
})();

document.addEventListener('DOMContentLoaded', App.init);
