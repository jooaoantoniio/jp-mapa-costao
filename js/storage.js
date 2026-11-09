'use strict';
/* =============================================================
   JP Mapa — Costão do Santinho · storage.js
   Estrutura: Prédio (polígono no mapa) → Sala (com andar) → Equipamentos.
   Equipamentos externos (sem sala) têm latitude/longitude própria.
   Dados no localStorage; fotos no IndexedDB (cabe muito mais).
   ============================================================= */

const TIPOS = {
  computador: {
    nome: 'Computador', plural: 'Computadores', prefixo: 'PC', cor: '#2563EB',
    svg: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'
  },
  impressora: {
    nome: 'Impressora', plural: 'Impressoras', prefixo: 'IMP', cor: '#0891B2',
    svg: '<path d="M7 9V4h10v5"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v6H7z"/>'
  },
  antena: {
    nome: 'Antena Wi-Fi', plural: 'Antenas Wi-Fi', prefixo: 'AP', cor: '#16A34A',
    svg: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M9 16a4.5 4.5 0 0 1 6 0"/><circle cx="12" cy="19.5" r="1.4" fill="currentColor" stroke="none"/>'
  },
  camera: {
    nome: 'Câmera', plural: 'Câmeras', prefixo: 'CAM', cor: '#EA580C',
    svg: '<rect x="2" y="7" width="13" height="10" rx="2"/><path d="M15 11l6-3.5v9L15 13z"/>'
  },
  catraca: {
    nome: 'Catraca', plural: 'Catracas', prefixo: 'CATRACA', cor: '#DB2777',
    svg: '<rect x="3" y="4" width="6" height="17" rx="1.5"/><path d="M9 9h12M9 9l8 8"/>'
  },
  relogio: {
    nome: 'Relógio de ponto', plural: 'Relógios de ponto', prefixo: 'PONTO', cor: '#7C3AED',
    svg: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'
  },
  servidor: {
    nome: 'Servidor', plural: 'Servidores', prefixo: 'SRV', cor: '#4338CA',
    svg: '<rect x="4" y="3" width="16" height="7" rx="1.5"/><rect x="4" y="14" width="16" height="7" rx="1.5"/><path d="M8 6.5h.01M8 17.5h.01M12 6.5h4M12 17.5h4"/>'
  },
  switch: {
    nome: 'Switch / Rack', plural: 'Switches / Racks', prefixo: 'SW', cor: '#334155',
    svg: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M3 14.5h18M6.5 7h.01M6.5 12h.01M6.5 17h.01"/>'
  },
  nobreak: {
    nome: 'Nobreak', plural: 'Nobreaks', prefixo: 'NOBREAK', cor: '#CA8A04',
    svg: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M13 7l-3 5h4l-3 5"/>'
  },
  outro: {
    nome: 'Outro', plural: 'Outros', prefixo: 'EQUIP', cor: '#6B7280',
    svg: '<path d="M21 8 12 3 3 8l9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/>'
  }
};
const TIPOS_ORDEM = Object.keys(TIPOS);

const STATUS = {
  funcionando: { nome: 'Funcionando' },
  defeito: { nome: 'Com defeito' },
  desativado: { nome: 'Desativado' }
};

const CORES_AREA = [
  ['#FACC15', 'Amarelo'], ['#38BDF8', 'Azul'], ['#4ADE80', 'Verde'], ['#FB923C', 'Laranja'],
  ['#F472B6', 'Rosa'], ['#A78BFA', 'Roxo'], ['#FFFFFF', 'Branco']
];

/* Texto sem acento e minúsculo (para comparar nomes). */
const chave = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/* ================= Fotos (IndexedDB) ================= */
const Fotos = (() => {
  const BANCO = 'jpmapa-costao-fotos', LOJA = 'fotos';
  let abrindo = null;
  function abrir() {
    if (!abrindo) {
      abrindo = new Promise((res, rej) => {
        if (!('indexedDB' in window)) { rej(new Error('Este navegador não permite guardar fotos.')); return; }
        const r = indexedDB.open(BANCO, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(LOJA);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    }
    return abrindo;
  }
  async function operar(modo, fn) {
    const db = await abrir();
    return new Promise((res, rej) => {
      const t = db.transaction(LOJA, modo);
      const req = fn(t.objectStore(LOJA));
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Sem espaço para salvar a foto.'));
    });
  }
  const salvar = (id, dataUrl) => operar('readwrite', (s) => s.put(dataUrl, id));
  const obter = (id) => operar('readonly', (s) => s.get(id));
  const excluir = (id) => operar('readwrite', (s) => s.delete(id)).catch(() => {});
  async function excluirVarias(ids) { for (const id of ids) await excluir(id); }
  async function todas() {
    const db = await abrir();
    return new Promise((res, rej) => {
      const out = {};
      const t = db.transaction(LOJA, 'readonly');
      const cur = t.objectStore(LOJA).openCursor();
      cur.onsuccess = () => { const c = cur.result; if (c) { out[c.key] = c.value; c.continue(); } };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
    });
  }
  const limpar = () => operar('readwrite', (s) => s.clear());
  return { salvar, obter, excluir, excluirVarias, todas, limpar };
})();

/* ================= Dados principais ================= */
const Store = (() => {
  const CHAVE = 'jpmapa-costao:dados:v1';
  let dados = vazio();
  let aoErro = (msg) => alert(msg);

  function vazio() { return { versao: 2, equipamentos: [], predios: [] }; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function agora() { return new Date().toISOString(); }
  const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

  function normalizar(d) {
    const brutos = Array.isArray(d && d.predios) ? d.predios : (Array.isArray(d && d.areas) ? d.areas : []);
    const predios = brutos.filter(Boolean).map((p) => ({
      observacoes: '', ...p,
      id: p.id || uid(),
      nome: String(p.nome || 'Prédio'),
      cor: p.cor || CORES_AREA[0][0],
      pontos: Array.isArray(p.pontos) && p.pontos.length >= 3 ? p.pontos.map((x) => [Number(x[0]), Number(x[1])]) : [],
      salas: (Array.isArray(p.salas) ? p.salas : []).filter(Boolean).map((s) => ({
        andar: '', responsavel: '', observacoes: '', vistoriadaEm: null, ...s,
        id: s.id || uid(), nome: String(s.nome || 'Sala')
      }))
    }));
    const salaValida = (pid, sid) => {
      const p = predios.find((x) => x.id === pid);
      return !!(p && p.salas.some((s) => s.id === sid));
    };
    const equipamentos = (Array.isArray(d && d.equipamentos) ? d.equipamentos : []).filter(Boolean).map((e) => ({
      ...e,
      id: e.id || uid(),
      tipo: TIPOS[e.tipo] ? e.tipo : 'outro',
      status: STATUS[e.status] ? e.status : 'funcionando',
      nome: String(e.nome || 'Sem nome'),
      lat: num(e.lat), lng: num(e.lng)
    })).filter((e) => (e.predioId && salaValida(e.predioId, e.salaId)) || (e.lat !== null && e.lng !== null))
      .map((e) => (e.predioId && salaValida(e.predioId, e.salaId) ? e : { ...e, predioId: null, salaId: null }));
    return { versao: 2, equipamentos, predios };
  }

  function carregar() {
    try {
      const t = localStorage.getItem(CHAVE);
      if (t) return normalizar(JSON.parse(t));
    } catch (e) { console.error('JP Mapa: erro ao ler dados', e); }
    return vazio();
  }

  function salvar() {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(dados));
      return true;
    } catch (e) {
      dados = carregar();
      aoErro(/quota/i.test(e.name + e.message)
        ? 'Sem espaço no navegador para salvar. Exporte um backup e apague itens antigos.'
        : 'Não foi possível salvar: ' + e.message);
      return false;
    }
  }

  function init(op = {}) {
    if (op.aoErro) aoErro = op.aoErro;
    dados = carregar();
  }

  /* ---------- Equipamentos ---------- */
  const equipamentos = () => dados.equipamentos;
  const equipamento = (id) => dados.equipamentos.find((e) => e.id === id) || null;
  const externos = () => dados.equipamentos.filter((e) => !e.salaId);
  const daSala = (sid) => dados.equipamentos.filter((e) => e.salaId === sid);
  const doPredio = (pid) => dados.equipamentos.filter((e) => e.predioId === pid);

  function salvarEquipamento(campos) {
    const { id, ...resto } = campos;
    let e = id ? equipamento(id) : null;
    if (e) Object.assign(e, resto, { atualizadoEm: agora() });
    else {
      e = { id: uid(), criadoEm: agora(), atualizadoEm: agora(), status: 'funcionando', lat: null, lng: null, predioId: null, salaId: null, ...resto };
      dados.equipamentos.push(e);
    }
    return salvar() ? e.id : null;
  }

  function moverEquipamento(id, lat, lng) {
    const e = equipamento(id);
    if (!e) return false;
    e.lat = lat; e.lng = lng; e.atualizadoEm = agora();
    return salvar();
  }

  function excluirEquipamento(id) {
    dados.equipamentos = dados.equipamentos.filter((e) => e.id !== id);
    return salvar();
  }

  /* "PC-SALA104-01" → "PC-SALA104-02"; sem número no fim → "Nome 2". */
  function proximoNome(nome, usados) {
    const m = /^(.*?)(\d+)$/.exec(nome);
    let base, n, tam;
    if (m) { base = m[1]; n = Number(m[2]); tam = m[2].length; }
    else { base = nome + ' '; n = 1; tam = 1; }
    let novo;
    do { n += 1; novo = base + String(n).padStart(tam, '0'); } while (usados.has(chave(novo)));
    usados.add(chave(novo));
    return novo;
  }

  /* Cria cópias (sem IP, MAC, patrimônio, série e foto, que são únicos). */
  function duplicarEquipamento(id, qtd) {
    const orig = equipamento(id);
    if (!orig) return [];
    const usados = new Set(dados.equipamentos.map((e) => chave(e.nome)));
    const novos = [];
    let ultimo = orig.nome;
    for (let i = 0; i < qtd; i++) {
      ultimo = proximoNome(ultimo, usados);
      const c = {
        ...orig, id: uid(), criadoEm: agora(), atualizadoEm: agora(), nome: ultimo,
        ip: '', mac: '', patrimonio: '', serie: '', posicaoRack: '', temFoto: false
      };
      if (!orig.salaId && orig.lat !== null) { c.lat = orig.lat - 0.00002 * (i + 1); c.lng = orig.lng + 0.00002 * (i + 1); }
      novos.push(c);
    }
    dados.equipamentos.push(...novos);
    return salvar() ? novos : [];
  }

  /* ---------- Prédios ---------- */
  const predios = () => dados.predios;
  const predio = (id) => dados.predios.find((p) => p.id === id) || null;

  function salvarPredio(campos) {
    const { id, ...resto } = campos;
    let p = id ? predio(id) : null;
    if (p) Object.assign(p, resto, { atualizadoEm: agora() });
    else {
      p = { id: uid(), criadoEm: agora(), atualizadoEm: agora(), observacoes: '', pontos: [], salas: [], cor: CORES_AREA[0][0], ...resto };
      dados.predios.push(p);
    }
    return salvar() ? p.id : null;
  }

  /* Exclui o prédio, as salas e os equipamentos dentro delas. Retorna os ids de equipamentos apagados. */
  function excluirPredio(id) {
    const ids = doPredio(id).map((e) => e.id);
    dados.predios = dados.predios.filter((p) => p.id !== id);
    dados.equipamentos = dados.equipamentos.filter((e) => e.predioId !== id);
    return salvar() ? ids : null;
  }

  /* ---------- Salas ---------- */
  function sala(pid, sid) {
    const p = predio(pid);
    return p ? p.salas.find((s) => s.id === sid) || null : null;
  }

  function salvarSala(pid, campos) {
    const p = predio(pid);
    if (!p) return null;
    const { id, ...resto } = campos;
    let s = id ? sala(pid, id) : null;
    if (s) Object.assign(s, resto);
    else { s = { id: uid(), criadoEm: agora(), andar: '', responsavel: '', observacoes: '', vistoriadaEm: null, ...resto }; p.salas.push(s); }
    p.atualizadoEm = agora();
    return salvar() ? s.id : null;
  }

  function excluirSala(pid, sid) {
    const p = predio(pid);
    if (!p) return null;
    const ids = daSala(sid).map((e) => e.id);
    p.salas = p.salas.filter((s) => s.id !== sid);
    dados.equipamentos = dados.equipamentos.filter((e) => e.salaId !== sid);
    return salvar() ? ids : null;
  }

  function marcarVistoria(pid, sid, vistoriada) {
    const s = sala(pid, sid);
    if (!s) return false;
    s.vistoriadaEm = vistoriada ? agora() : null;
    return salvar();
  }

  /* ---------- Planilha (CSV) ---------- */
  /* registros: [{predio, andar, sala, tipo, tipoOutro, nome, marca, modelo, ip, mac, patrimonio, status, observacoes}] */
  function aplicarPlanilha(registros) {
    const r = { predios: 0, salas: 0, equipamentos: 0, ignorados: 0 };
    registros.forEach((reg) => {
      let p = dados.predios.find((x) => chave(x.nome) === chave(reg.predio));
      if (!p) {
        p = { id: uid(), criadoEm: agora(), atualizadoEm: agora(), nome: reg.predio, cor: CORES_AREA[dados.predios.length % CORES_AREA.length][0], observacoes: '', pontos: [], salas: [] };
        dados.predios.push(p); r.predios++;
      }
      const nomeSala = reg.sala || 'Geral';
      let s = p.salas.find((x) => chave(x.nome) === chave(nomeSala) && chave(x.andar) === chave(reg.andar));
      if (!s) {
        s = { id: uid(), criadoEm: agora(), nome: nomeSala, andar: reg.andar || '', responsavel: '', observacoes: '', vistoriadaEm: null };
        p.salas.push(s); r.salas++;
      }
      // Mesmo nome na mesma sala = já importado antes: não duplica.
      if (dados.equipamentos.some((e) => e.salaId === s.id && chave(e.nome) === chave(reg.nome))) { r.ignorados++; return; }
      dados.equipamentos.push({
        id: uid(), criadoEm: agora(), atualizadoEm: agora(), lat: null, lng: null,
        predioId: p.id, salaId: s.id, tipo: reg.tipo, tipoOutro: reg.tipoOutro || '', nome: reg.nome,
        marca: reg.marca, modelo: reg.modelo, ip: reg.ip, mac: reg.mac, patrimonio: reg.patrimonio,
        status: reg.status, observacoes: reg.observacoes,
        funcao: reg.funcao || '', so: reg.so || '', rack: reg.rack || '', posicaoRack: reg.posicaoRack || ''
      });
      r.equipamentos++;
    });
    return salvar() ? r : null;
  }

  /* ---------- Backup ---------- */
  function exportar(fotos) {
    return JSON.stringify({ app: 'JP Mapa — Costão do Santinho', versao: 2, exportadoEm: agora(), ...dados, fotos: fotos || {} });
  }

  function lerBackup(texto) {
    let obj;
    try { obj = JSON.parse(texto); } catch (e) { throw new Error('O arquivo não é um JSON válido.'); }
    if (!obj || (!Array.isArray(obj.equipamentos) && !Array.isArray(obj.predios) && !Array.isArray(obj.areas))) {
      throw new Error('Este arquivo não parece ser um backup do JP Mapa.');
    }
    const fotos = obj.fotos && typeof obj.fotos === 'object' ? obj.fotos : {};
    return { ...normalizar(obj), fotos };
  }

  function importar(novo, modo) {
    if (modo === 'substituir') dados = { versao: 2, equipamentos: novo.equipamentos, predios: novo.predios };
    else {
      const mesclar = (lista, itens) => itens.forEach((n) => {
        const i = lista.findIndex((x) => x.id === n.id);
        if (i >= 0) lista[i] = n; else lista.push(n);
      });
      mesclar(dados.predios, novo.predios);
      mesclar(dados.equipamentos, novo.equipamentos);
    }
    return salvar();
  }

  function uso() {
    try { return (localStorage.getItem(CHAVE) || '').length; } catch (e) { return 0; }
  }

  /* ---------- Exemplos (posições aproximadas: arraste/edite para corrigir) ---------- */
  function carregarExemplos() {
    const base = { criadoEm: agora(), atualizadoEm: agora(), status: 'funcionando', marca: '', modelo: '', ip: '', mac: '', patrimonio: '', observacoes: '' };
    const salasRec = [
      { id: uid(), nome: 'Balcão de check-in', andar: 'Térreo', responsavel: 'Recepção — turno A', observacoes: '', vistoriadaEm: agora() },
      { id: uid(), nome: 'Rack TI', andar: 'Térreo', responsavel: 'Equipe de TI', observacoes: 'Chave com a governança.', vistoriadaEm: null },
      { id: uid(), nome: 'Gerência', andar: '1º andar', responsavel: '', observacoes: '', vistoriadaEm: null }
    ];
    const salasEsp = [
      { id: uid(), nome: 'Entrada do ginásio', andar: 'Térreo', responsavel: '', observacoes: '', vistoriadaEm: null }
    ];
    const rec = {
      id: uid(), criadoEm: agora(), nome: 'Recepção (exemplo)', cor: '#FACC15', observacoes: 'Contorno aproximado: ajuste no satélite.', salas: salasRec,
      pontos: [[-27.46452, -48.38030], [-27.46452, -48.37938], [-27.46512, -48.37938], [-27.46512, -48.38030]]
    };
    const esp = {
      id: uid(), criadoEm: agora(), nome: 'Centro Esportivo (exemplo)', cor: '#4ADE80', observacoes: 'Contorno aproximado: ajuste no satélite.', salas: salasEsp,
      pontos: [[-27.46472, -48.38248], [-27.46472, -48.38182], [-27.46522, -48.38182], [-27.46522, -48.38248]]
    };
    const em = (p, s, tipo, nome, extra = {}) => ({ ...base, id: uid(), predioId: p.id, salaId: s.id, lat: null, lng: null, tipo, nome, ...extra });
    const fora = (tipo, nome, lat, lng, extra = {}) => ({ ...base, id: uid(), predioId: null, salaId: null, tipo, nome, lat, lng, ...extra });
    dados.predios.push(rec, esp);
    dados.equipamentos.push(
      em(rec, salasRec[0], 'computador', 'PC-CHECKIN-01', { marca: 'Dell', modelo: 'OptiPlex 7010', ip: '10.10.1.21', patrimonio: 'CS-00121' }),
      em(rec, salasRec[0], 'computador', 'PC-CHECKIN-02', { marca: 'Dell', modelo: 'OptiPlex 7010', ip: '10.10.1.22', patrimonio: 'CS-00122' }),
      em(rec, salasRec[0], 'impressora', 'IMP-CHECKIN-01', { marca: 'Epson', modelo: 'TM-T20X', status: 'defeito', observacoes: 'Papel enroscando. Verificar rolete.' }),
      em(rec, salasRec[1], 'servidor', 'SRV-RECEPCAO-01', { marca: 'Dell', modelo: 'PowerEdge R650', ip: '10.10.0.10', patrimonio: 'CS-00010', funcao: 'Controlador de domínio (AD) e arquivos', so: 'Windows Server 2022', rack: 'Rack 1', posicaoRack: 'U20-U21' }),
      em(rec, salasRec[1], 'switch', 'SW-RECEPCAO-01', { marca: 'HPE Aruba', modelo: '2930F 48G', ip: '10.10.0.2', patrimonio: 'CS-00002', rack: 'Rack 1', posicaoRack: 'U40' }),
      em(rec, salasRec[1], 'nobreak', 'NOBREAK-RECEPCAO', { marca: 'APC', modelo: 'Smart-UPS 3000', rack: 'Rack 1', posicaoRack: 'U1-U2' }),
      em(esp, salasEsp[0], 'catraca', 'CATRACA-ESPORTES-01', { marca: 'Henry', modelo: 'Lumen Advance', ip: '10.10.9.10', patrimonio: 'CS-00910' }),
      em(esp, salasEsp[0], 'relogio', 'PONTO-ESPORTES-01', { marca: 'Control iD', modelo: 'iDClass', ip: '10.10.9.11' }),
      fora('camera', 'CAM-ESTACIONAMENTO-02', -27.46383, -48.38155, { area: 'Estacionamento', local: 'Poste 4', marca: 'Intelbras', modelo: 'VIP 3230', ip: '10.10.8.42', status: 'defeito', observacoes: '[EXEMPLO] Imagem com chuvisco. Verificar conector.' }),
      fora('antena', 'AP-PISCINA-01', -27.46640, -48.37775, { area: 'Piscinas', local: 'Poste ao lado do bar', marca: 'Ubiquiti', modelo: 'UniFi U6 Mesh', ip: '10.10.5.11', observacoes: '[EXEMPLO] Posição aproximada.' })
    );
    return salvar();
  }

  return {
    init, equipamentos, equipamento, externos, daSala, doPredio,
    salvarEquipamento, moverEquipamento, excluirEquipamento, duplicarEquipamento,
    predios, predio, salvarPredio, excluirPredio, sala, salvarSala, excluirSala, marcarVistoria,
    aplicarPlanilha, exportar, lerBackup, importar, uso, carregarExemplos
  };
})();
