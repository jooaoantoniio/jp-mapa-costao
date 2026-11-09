'use strict';
/* =============================================================
   JP Mapa — Costão do Santinho · ui.js
   Ícones, marcadores, modais, formulários, confirmações e avisos.
   ============================================================= */

const UI = (() => {
  const ICONES = {
    mais: '<path d="M12 5v14M5 12h14"/>',
    menos: '<path d="M5 12h14"/>',
    editar: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    lixeira: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
    busca: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    camadas: '<path d="M12 3 2 8l10 5 10-5-10-5z"/><path d="M2 13l10 5 10-5"/>',
    satelite: '<path d="M13 7 9 3 5 7l4 4M17 11l4 4-4 4-4-4M8 12l4 4M16 8l-4-4"/><path d="M5 19a4 4 0 0 0-2-3.5M9 21a8 8 0 0 0-6-7"/><circle cx="13" cy="11" r="2"/>',
    ruas: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    gps: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
    area: '<path d="M4 7l6-3 10 4-2 11-12 1z"/><circle cx="4" cy="7" r="1.5"/><circle cx="10" cy="4" r="1.5"/><circle cx="20" cy="8" r="1.5"/><circle cx="18" cy="19" r="1.5"/><circle cx="6" cy="20" r="1.5"/>',
    alvo: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    alerta: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>',
    baixar: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    enviar: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
    estrela: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
    sair: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    cadeado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    link: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    pino: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    expandir: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    lista: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    galeria: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    voltar: '<path d="M15 18l-6-6 6-6"/>',
    predio: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h.01M15 15h.01M10 21v-3h4v3"/>',
    porta: '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18"/><path d="M15 12h.01"/>',
    planilha: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>',
    seta: '<path d="M9 18l6-6-6-6"/>'
  };

  function svg(paths, tam) {
    const dim = tam ? ` width="${tam}" height="${tam}"` : '';
    return `<svg viewBox="0 0 24 24"${dim} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
  }
  const icone = (nome, tam = 18) => svg(ICONES[nome] || '', tam);

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  const tipoInfo = (tipo) => TIPOS[tipo] || TIPOS.outro;
  const nomeTipo = (eq) => (eq.tipo === 'outro' && eq.tipoOutro ? eq.tipoOutro : tipoInfo(eq.tipo).nome);

  /* Marcador redondo com ícone. tam: '' (mapa), 'p' (listas), 'g' (cartão). */
  function pin(eq, tam = '') {
    const t = tipoInfo(eq.tipo);
    const st = eq.status || 'funcionando';
    return `<span class="pin${tam ? ' pin-' + tam : ''} st-${st}" style="--cor:${t.cor}">${svg(t.svg)}${st === 'defeito' ? '<span class="pin-alerta">!</span>' : ''}</span>`;
  }
  const pinTipo = (tipo, tam = 'p') => pin({ tipo, status: 'funcionando' }, tam);

  const plural = (n, sing, plur) => `${n} ${n === 1 ? sing : plur}`;
  function dataBR(v) {
    const d = v ? new Date(v) : null;
    return d && !isNaN(d) ? d.toLocaleDateString('pt-BR') : '';
  }
  function dataHoraBR(v) {
    const d = v ? new Date(v) : new Date();
    return isNaN(d) ? '' : d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  const ehCelular = () => window.matchMedia('(max-width: 760px)').matches;

  /* ---------- Avisos rápidos ---------- */
  function toast(msg, tipo = 'info', ms = 3200) {
    const caixa = document.getElementById('toasts');
    const t = document.createElement('div');
    t.className = 'toast toast-' + tipo;
    t.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
    t.textContent = msg;
    caixa.appendChild(t);
    requestAnimationFrame(() => t.classList.add('visivel'));
    setTimeout(() => { t.classList.remove('visivel'); setTimeout(() => t.remove(), 300); }, ms);
  }

  /* ---------- Modais ---------- */
  const pilha = [];
  const temModal = () => pilha.length > 0;

  function modal({ titulo, corpo, rodape = '', aoFechar, fecharFora = true, classe = '' }) {
    const fundo = document.createElement('div');
    fundo.className = 'modal-fundo';
    fundo.innerHTML = `<div class="modal ${classe}" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
      <div class="modal-cab"><h2>${esc(titulo)}</h2>
        <button type="button" class="btn-icone" data-fechar aria-label="Fechar">${icone('fechar', 20)}</button></div>
      <div class="modal-corpo">${corpo}</div>
      ${rodape ? `<div class="modal-rodape">${rodape}</div>` : ''}
    </div>`;
    document.body.appendChild(fundo);
    const anterior = document.activeElement;
    let fechado = false;
    const api = { el: fundo, fechar };
    pilha.push(api);

    function fechar() {
      if (fechado) return;
      fechado = true;
      pilha.splice(pilha.indexOf(api), 1);
      fundo.classList.remove('visivel');
      setTimeout(() => fundo.remove(), 160);
      if (aoFechar) aoFechar();
      if (anterior && anterior.focus && document.contains(anterior)) anterior.focus({ preventScroll: true });
    }
    if (fecharFora) fundo.addEventListener('mousedown', (e) => { if (e.target === fundo) fechar(); });
    fundo.querySelector('[data-fechar]').addEventListener('click', fechar);
    requestAnimationFrame(() => fundo.classList.add('visivel'));
    return api;
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pilha.length) {
      e.stopPropagation();
      pilha[pilha.length - 1].fechar();
    }
  }, true);

  function confirmar(msg, { titulo = 'Confirmar exclusão', textoOk = 'Excluir', perigo = true } = {}) {
    return new Promise((resolve) => {
      let ok = false;
      const m = modal({
        titulo, classe: 'modal-p',
        corpo: `<div class="confirmar">${perigo ? `<span class="confirmar-icone">${icone('alerta', 24)}</span>` : ''}<p>${msg}</p></div>`,
        rodape: `<button type="button" class="btn btn-sec" data-r="nao">Cancelar</button>
                 <button type="button" class="btn ${perigo ? 'btn-perigo' : 'btn-pri'}" data-r="sim">${esc(textoOk)}</button>`,
        aoFechar: () => resolve(ok)
      });
      m.el.querySelector('[data-r=nao]').onclick = () => m.fechar();
      m.el.querySelector('[data-r=sim]').onclick = () => { ok = true; m.fechar(); };
      setTimeout(() => m.el.querySelector('[data-r=nao]').focus(), 30);
    });
  }

  function escolher({ titulo, msg, opcoes }) {
    return new Promise((resolve) => {
      let valor = null;
      const m = modal({
        titulo, classe: 'modal-p',
        corpo: `<div class="confirmar"><p>${msg}</p></div>`,
        rodape: `<button type="button" class="btn btn-sec" data-cancelar>Cancelar</button>` +
          opcoes.map((o, i) => `<button type="button" class="btn ${o.classe || 'btn-sec'}" data-i="${i}">${esc(o.texto)}</button>`).join(''),
        aoFechar: () => resolve(valor)
      });
      m.el.querySelector('[data-cancelar]').onclick = () => m.fechar();
      m.el.querySelectorAll('[data-i]').forEach((b) => {
        b.onclick = () => { valor = opcoes[Number(b.dataset.i)].valor; m.fechar(); };
      });
    });
  }

  /* Grade de tipos para escolher (usado no "cadastrar aqui" do GPS). */
  function escolherTipo(titulo = 'Qual equipamento está aqui?') {
    return new Promise((resolve) => {
      let valor = null;
      const m = modal({
        titulo, classe: 'modal-p',
        corpo: `<div class="grade-tipos grade-tipos-modal">${TIPOS_ORDEM.map((t) =>
          `<button type="button" class="btn-tipo" data-tipo="${t}">${pinTipo(t)}<span>${esc(TIPOS[t].nome)}</span></button>`).join('')}</div>`,
        aoFechar: () => resolve(valor)
      });
      m.el.querySelectorAll('[data-tipo]').forEach((b) => {
        b.onclick = () => { valor = b.dataset.tipo; m.fechar(); };
      });
    });
  }

  /* ---------- Formulários ---------- */
  let seq = 0;
  function campoHtml(c, v, fid) {
    const id = `${fid}_${c.nome}`;
    const req = c.obrigatorio ? ' required' : '';
    const ph = c.placeholder ? ` placeholder="${esc(c.placeholder)}"` : '';
    const im = c.inputmode ? ` inputmode="${c.inputmode}"` : '';
    let ctrl;
    if (c.tipo === 'select') {
      ctrl = `<select id="${id}" name="${c.nome}"${req}>${c.opcoes.map(([val, txt]) =>
        `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(txt)}</option>`).join('')}</select>`;
    } else if (c.tipo === 'textarea') {
      ctrl = `<textarea id="${id}" name="${c.nome}" rows="3"${ph}${req}>${esc(v || '')}</textarea>`;
    } else if (c.tipo === 'foto') {
      ctrl = `<div class="foto-campo" data-foto-campo>
        <div class="foto-preview" data-preview hidden><img alt="Foto do equipamento">
          <button type="button" class="foto-remover" data-remover aria-label="Remover foto">${icone('fechar', 16)}</button></div>
        <div class="foto-botoes">
          <label class="btn btn-sec">${icone('camera', 17)} Tirar foto<input type="file" accept="image/*" capture="environment" data-arquivo hidden></label>
          <label class="btn btn-sec">${icone('galeria', 17)} Galeria<input type="file" accept="image/*" data-arquivo hidden></label>
        </div>
        <input type="hidden" name="${c.nome}" value="${v ? '__manter__' : ''}">
        <small class="ajuda" data-info>Opcional. A foto é reduzida para no máximo 200 KB.</small></div>`;
    } else if (c.tipo === 'cores') {
      const atual = v || c.opcoes[0][0];
      ctrl = `<div class="cores" role="radiogroup">${c.opcoes.map(([cor, nome]) => `
        <label class="cor" title="${esc(nome)}"><input type="radio" name="${c.nome}" value="${cor}"${cor === atual ? ' checked' : ''}>
          <span style="--c:${cor}"></span><small>${esc(nome)}</small></label>`).join('')}</div>`;
    } else {
      const lista = c.lista && c.lista.length ? `${id}_l` : '';
      ctrl = `<input type="${c.tipo || 'text'}" id="${id}" name="${c.nome}" value="${esc(v == null ? '' : v)}"${ph}${im}${req}
        autocomplete="off"${c.step ? ` step="${c.step}"` : ''}${c.maxlength ? ` maxlength="${c.maxlength}"` : ''}${lista ? ` list="${lista}"` : ''}>
        ${lista ? `<datalist id="${lista}">${c.lista.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}`;
    }
    return `<div class="campo${c.largo ? ' largo' : ''}${c.classe ? ' ' + c.classe : ''}">
      <label class="rotulo" for="${id}">${esc(c.rotulo)}${c.obrigatorio ? ' <span class="obrig">*</span>' : ''}</label>
      ${ctrl}${c.ajuda ? `<small class="ajuda">${c.ajuda}</small>` : ''}</div>`;
  }

  /* Abre um formulário em modal. Resolve com {campo: valor, _botao} ou null.
     Campos com grupo:'mais' ficam numa seção recolhível "Mais detalhes (opcional)".
     botoes: botões extras de envio, ex.: [{ texto: 'Salvar e adicionar outro', valor: 'outro' }]. */
  function formulario({ titulo, campos, valores = {}, textoOk = 'Salvar', aoRenderizar, topo = '', botoes = [], maisAberto = false, fotoAtual = null }) {
    return new Promise((resolve) => {
      const fid = 'f' + (++seq);
      let resultado = null;
      const principais = campos.filter((c) => c.grupo !== 'mais');
      const mais = campos.filter((c) => c.grupo === 'mais');
      const m = modal({
        titulo, fecharFora: false,
        corpo: `${topo}<form id="${fid}" class="form-grade">${principais.map((c) => campoHtml(c, valores[c.nome], fid)).join('')}
          ${mais.length ? `<details class="mais-detalhes largo"${maisAberto ? ' open' : ''}><summary>Mais detalhes <small>(opcional)</small></summary>
            <div class="form-grade">${mais.map((c) => campoHtml(c, valores[c.nome], fid)).join('')}</div></details>` : ''}</form>`,
        rodape: `<button type="button" class="btn btn-sec" data-cancelar>Cancelar</button>
                 ${botoes.map((b) => `<button type="submit" form="${fid}" class="btn ${b.classe || 'btn-sec'}" value="${esc(b.valor)}">${esc(b.texto)}</button>`).join('')}
                 <button type="submit" form="${fid}" class="btn btn-pri" value="ok">${esc(textoOk)}</button>`,
        aoFechar: () => resolve(resultado)
      });
      const form = m.el.querySelector('form');
      let processandoFoto = 0;
      m.el.querySelector('[data-cancelar]').onclick = () => m.fechar();

      // Campo de foto: comprime antes de guardar no campo oculto.
      form.querySelectorAll('[data-foto-campo]').forEach((box) => {
        const prev = box.querySelector('[data-preview]'), img = prev.querySelector('img');
        const oculto = box.querySelector('input[type=hidden]'), info = box.querySelector('[data-info]');
        const mostrar = (url) => { img.src = url; prev.hidden = false; };
        if (fotoAtual) Promise.resolve(fotoAtual).then((url) => { if (url && oculto.value === '__manter__') mostrar(url); }).catch(() => {});
        box.querySelector('[data-remover]').onclick = () => { oculto.value = ''; prev.hidden = true; img.removeAttribute('src'); info.textContent = 'Foto removida.'; };
        box.querySelectorAll('[data-arquivo]').forEach((inp) => {
          inp.addEventListener('change', async () => {
            const f = inp.files[0];
            inp.value = '';
            if (!f) return;
            processandoFoto++;
            info.textContent = 'Preparando foto…';
            try {
              const r = await comprimirFoto(f);
              oculto.value = r.dataUrl;
              mostrar(r.dataUrl);
              info.textContent = `Foto pronta (${Math.round(r.bytes / 1024)} KB).`;
            } catch (er) { info.textContent = er.message; }
            processandoFoto--;
          });
        });
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (processandoFoto) { toast('Aguarde a foto terminar de carregar.'); return; }
        const r = { _botao: (e.submitter && e.submitter.value) || 'ok' };
        campos.forEach((c) => {
          const inp = form.elements[c.nome];
          if (!inp) return;
          r[c.nome] = String(inp.value == null ? '' : inp.value).trim();
        });
        resultado = r;
        m.fechar();
      });
      // Campo obrigatório dentro de "Mais detalhes" recolhido: abre a seção para mostrar o erro.
      form.addEventListener('invalid', (e) => { const d = e.target.closest('details'); if (d) d.open = true; }, true);
      if (aoRenderizar) aoRenderizar(form, m.el);
      if (window.matchMedia('(pointer: fine)').matches) {
        const primeiro = form.querySelector('input:not([type=radio]), select, textarea');
        setTimeout(() => primeiro && primeiro.focus(), 40);
      }
    });
  }

  /* ---------- Fotos ---------- */
  function carregarImagem(file) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file);
      const i = new Image();
      i.onload = () => { URL.revokeObjectURL(u); res(i); };
      i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Não foi possível ler esta imagem. Tente outra foto.')); };
      i.src = u;
    });
  }

  /* Reduz tamanho e qualidade até caber em maxBytes (padrão 200 KB). */
  async function comprimirFoto(file, maxBytes = 200 * 1024) {
    const img = await carregarImagem(file);
    const W = img.naturalWidth, H = img.naturalHeight;
    let lado = 1600, q = 0.82, url = '', bytes = Infinity;
    for (let i = 0; i < 16 && bytes > maxBytes; i++) {
      const f = Math.min(1, lado / Math.max(W, H));
      const w = Math.max(1, Math.round(W * f)), h = Math.max(1, Math.round(H * f));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      url = c.toDataURL('image/jpeg', q);
      bytes = Math.ceil(((url.length - url.indexOf(',') - 1) * 3) / 4);
      if (q > 0.55) q -= 0.1; else { lado = Math.round(lado * 0.8); q = 0.72; }
    }
    return { dataUrl: url, bytes };
  }

  function verFoto(url, titulo = 'Foto') {
    modal({ titulo, classe: 'modal-foto', corpo: `<img class="foto-grande" src="${esc(url)}" alt="${esc(titulo)}">` });
  }

  /* ---------- CSV ---------- */
  async function lerTextoArquivo(file) {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, ''); }
    catch (e) { return new TextDecoder('windows-1252').decode(buf); } // CSV salvo pelo Excel em português
  }

  function parseCSV(texto) {
    const t = texto.replace(/^﻿/, '');
    const primeira = t.split(/\r?\n/)[0] || '';
    const conta = (c) => primeira.split(c).length - 1;
    const sep = conta('\t') > conta(';') && conta('\t') > conta(',') ? '\t' : (conta(';') >= conta(',') ? ';' : ',');
    const linhas = [];
    let campo = '', linha = [], aspas = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (aspas) {
        if (ch === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
        else campo += ch;
      } else if (ch === '"') aspas = true;
      else if (ch === sep) { linha.push(campo); campo = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && t[i + 1] === '\n') i++;
        linha.push(campo); linhas.push(linha); linha = []; campo = '';
      } else campo += ch;
    }
    if (campo !== '' || linha.length) { linha.push(campo); linhas.push(linha); }
    return linhas.filter((l) => l.some((c) => c.trim() !== ''));
  }

  function baixar(nome, conteudo, mime) {
    const blob = new Blob([conteudo], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  return {
    icone, svg, esc, norm, tipoInfo, nomeTipo, pin, pinTipo, plural, dataBR, dataHoraBR, ehCelular,
    toast, modal, temModal, confirmar, escolher, escolherTipo, formulario, baixar,
    comprimirFoto, verFoto, lerTextoArquivo, parseCSV
  };
})();
