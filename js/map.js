'use strict';
/* =============================================================
   JP Mapa — Costão do Santinho · map.js
   Mapa Leaflet (satélite Esri / ruas OSM), marcadores com
   agrupamento (markercluster), áreas desenhadas (Geoman) e GPS.
   ============================================================= */

const MapView = (() => {
  const CENTRO = [-27.464167, -48.383056];
  const ZOOM_INICIAL = 17;

  let map = null, grupo = null, camadaAreas = null;
  const camadas = {};
  let camadaAtual = 'satelite';
  const marcadores = new Map();
  const poligonos = new Map();
  let filtros = { ocultos: new Set(), somenteDefeito: false, mostrarNomes: false };
  let cb = {};
  let tipoArmado = null, selecionado = null, areaSelecionada = null;
  let desenhando = false, editando = null;
  const gps = { ativo: false, ponto: null, circulo: null, ultimo: null, primeiro: true };

  const disponivel = () => typeof window.L !== 'undefined';
  const arred = (v) => Math.round(v * 1e7) / 1e7;

  function montar(el, op = {}) {
    if (!disponivel()) throw new Error('Leaflet não carregou');
    cb = op.callbacks || {};
    if (op.filtros) filtros = op.filtros;
    try { const c = localStorage.getItem('jpmapa-costao:camada'); if (c === 'satelite' || c === 'ruas') camadaAtual = c; } catch (e) { /* ok */ }

    map = L.map(el, {
      center: CENTRO, zoom: ZOOM_INICIAL, minZoom: 3, maxZoom: 20,
      zoomControl: false, attributionControl: true, tap: true
    });
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');

    camadas.satelite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 20, maxNativeZoom: 19,
      attribution: 'Imagens &copy; <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a> — Fonte: Esri, Maxar, Earthstar Geographics e comunidade GIS'
    });
    camadas.ruas = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 20, maxNativeZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    });
    camadas[camadaAtual].addTo(map);

    camadaAreas = L.layerGroup().addTo(map);
    // Se o plugin de agrupamento não carregar, usa um grupo simples (sem agrupar).
    grupo = L.markerClusterGroup ? L.markerClusterGroup({
      showCoverageOnHover: false, maxClusterRadius: 48, disableClusteringAtZoom: 19,
      spiderfyOnMaxZoom: true, chunkedLoading: true, iconCreateFunction: iconeGrupo
    }) : L.featureGroup();
    map.addLayer(grupo);

    map.on('click', (e) => clique(e.latlng));
    map.on('locationfound', aoAcharLocal);
    map.on('locationerror', (e) => { pararGPS(); if (cb.aoErroGPS) cb.aoErroGPS(e); });
    map.on('zoomend', () => el.classList.toggle('zoom-longe', map.getZoom() < 16));

    if (map.pm) {
      map.pm.setLang('pt_br');
      map.on('pm:create', aoCriarPoligono);
    }
  }

  /* ---------- Camadas ---------- */
  function alternarCamada() {
    if (!map) return camadaAtual;
    map.removeLayer(camadas[camadaAtual]);
    camadaAtual = camadaAtual === 'satelite' ? 'ruas' : 'satelite';
    camadas[camadaAtual].addTo(map);
    try { localStorage.setItem('jpmapa-costao:camada', camadaAtual); } catch (e) { /* ok */ }
    return camadaAtual;
  }
  const camada = () => camadaAtual;

  /* ---------- Equipamentos ---------- */
  function visivel(eq) {
    if (filtros.ocultos.has(eq.tipo)) return false;
    if (filtros.somenteDefeito && eq.status !== 'defeito') return false;
    return true;
  }

  function iconeGrupo(cluster) {
    const filhos = cluster.getAllChildMarkers();
    const def = filhos.filter((m) => m.options.status === 'defeito').length;
    const n = cluster.getChildCount();
    const tam = n < 10 ? 38 : n < 50 ? 44 : 50;
    return L.divIcon({
      className: 'grupo-wrap',
      html: `<div class="grupo${def ? ' grupo-def' : ''}" title="${n} equipamentos${def ? `, ${def} com defeito` : ''}"><span>${n}</span>${def ? `<i>${def}</i>` : ''}</div>`,
      iconSize: [tam, tam]
    });
  }

  function renderizar(lista) {
    if (!map) return;
    grupo.clearLayers();
    marcadores.clear();
    const novos = [];
    lista.forEach((eq) => {
      if (!visivel(eq)) return;
      const m = L.marker([eq.lat, eq.lng], {
        icon: L.divIcon({ className: 'marcador', html: UI.pin(eq), iconSize: [38, 38], iconAnchor: [19, 19], tooltipAnchor: [0, -17] }),
        draggable: true, riseOnHover: true, autoPan: true, status: eq.status,
        alt: `${UI.nomeTipo(eq)}: ${eq.nome}`
      });
      m.bindTooltip(UI.esc(eq.nome), { direction: 'top', permanent: filtros.mostrarNomes, className: 'tt-eq' + (filtros.mostrarNomes ? ' tt-fixo' : '') });
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (tipoArmado) { clique(e.latlng); return; }
        if (cb.aoSelecionar) cb.aoSelecionar(eq.id);
      });
      m.on('dragstart', () => { const el = m.getElement(); if (el) el.classList.add('arrastando'); });
      m.on('dragend', () => {
        const ll = m.getLatLng();
        if (cb.aoMover) cb.aoMover(eq.id, arred(ll.lat), arred(ll.lng));
      });
      m.on('add', () => { if (eq.id === selecionado) { const el = m.getElement(); if (el) el.classList.add('selecionado'); } });
      marcadores.set(eq.id, m);
      novos.push(m);
    });
    if (grupo.addLayers) grupo.addLayers(novos); else novos.forEach((m) => grupo.addLayer(m));
    marcarSelecionado(selecionado);
  }

  function definirFiltros(f) { filtros = f; }

  function marcarSelecionado(id) {
    selecionado = id;
    marcadores.forEach((m, mid) => {
      const el = m.getElement();
      if (el) el.classList.toggle('selecionado', mid === id);
      m.setZIndexOffset(mid === id ? 1000 : 0);
    });
  }

  function focar(id, zoom = 19) {
    const m = marcadores.get(id);
    if (!map || !m) return;
    map.flyTo(m.getLatLng(), Math.max(map.getZoom(), zoom), { duration: 0.8 });
    map.once('moveend', () => {
      const el = m.getElement();
      if (!el) return;
      el.classList.add('selecionado');
      el.classList.remove('pulsar'); void el.offsetWidth; el.classList.add('pulsar');
      setTimeout(() => el.classList.remove('pulsar'), 2200);
    });
  }

  function irPara(lat, lng, zoom = 19) { if (map) map.flyTo([lat, lng], zoom, { duration: 0.8 }); }
  function inicio() { if (map) map.flyTo(CENTRO, ZOOM_INICIAL, { duration: 0.8 }); }
  function zoomMais() { if (map) map.zoomIn(); }
  function zoomMenos() { if (map) map.zoomOut(); }

  /* ---------- Posicionar ---------- */
  function armar(tipo) { tipoArmado = tipo; map.getContainer().classList.add('colocando'); }
  function desarmar() { tipoArmado = null; if (map) map.getContainer().classList.remove('colocando'); }

  function clique(latlng) {
    if (desenhando || editando) return;
    if (tipoArmado) {
      const t = tipoArmado;
      if (cb.aoColocar) cb.aoColocar(t, arred(latlng.lat), arred(latlng.lng));
      return;
    }
    if (cb.aoClicarFundo) cb.aoClicarFundo();
  }

  /* ---------- Áreas ---------- */
  function centroide(pontos) {
    let lat = 0, lng = 0;
    pontos.forEach((p) => { lat += p[0]; lng += p[1]; });
    return [lat / pontos.length, lng / pontos.length];
  }

  /* Ponto dentro do polígono (algoritmo do raio). */
  function dentro(lat, lng, pontos) {
    let d = false;
    for (let i = 0, j = pontos.length - 1; i < pontos.length; j = i++) {
      const [yi, xi] = pontos[i], [yj, xj] = pontos[j];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) d = !d;
    }
    return d;
  }

  /* resumo(a) → texto da 2ª linha do rótulo, ex.: "12 salas · 34 equip." */
  let resumoArea = () => '';
  function renderAreas(lista, resumo) {
    if (!map) return;
    if (resumo) resumoArea = resumo;
    camadaAreas.clearLayers();
    poligonos.clear();
    lista.forEach((a) => {
      if (!a.pontos || a.pontos.length < 3) return;
      const sub = resumoArea(a);
      const sel = a.id === areaSelecionada;
      const pol = L.polygon(a.pontos, {
        color: a.cor, weight: sel ? 4 : 2.5, opacity: 1, fillColor: a.cor, fillOpacity: sel ? 0.22 : 0.12,
        dashArray: sel ? null : '6 5', bubblingMouseEvents: false, interactive: !desenhando
      });
      pol.bindTooltip(`<strong>${UI.esc(a.nome)}</strong>${sub ? `<small>${UI.esc(sub)}</small>` : ''}`, {
        permanent: true, direction: 'center', className: 'rotulo-area', interactive: false
      });
      pol.on('click', (e) => {
        if (desenhando || editando) return;
        if (tipoArmado) { clique(e.latlng); return; }
        if (cb.aoSelecionarArea) cb.aoSelecionarArea(a.id);
      });
      pol.addTo(camadaAreas);
      // Rótulo no centro (o tooltip "center" usa o centro do contorno)
      pol.openTooltip(L.latLng(centroide(a.pontos)));
      poligonos.set(a.id, pol);
    });
  }

  function marcarArea(id) { areaSelecionada = id; }

  function focarArea(id) {
    const p = poligonos.get(id);
    if (!map || !p) return;
    // Deixa espaço para o painel aberto (direita no computador, embaixo no celular).
    const cel = UI.ehCelular();
    map.flyToBounds(p.getBounds(), {
      paddingTopLeft: cel ? [30, 80] : [340, 90],
      paddingBottomRight: cel ? [30, Math.round(window.innerHeight * 0.55)] : [420, 40],
      maxZoom: 19, duration: 0.8
    });
  }

  function iniciarDesenho() {
    if (!map || !map.pm) return false;
    desenhando = true;
    desarmar();
    camadaAreas.eachLayer((l) => { l.options.interactive = false; if (l._path) l._path.style.pointerEvents = 'none'; });
    map.pm.enableDraw('Polygon', {
      snappable: false, allowSelfIntersection: false, finishOn: null,
      templineStyle: { color: '#FACC15', weight: 3 },
      hintlineStyle: { color: '#FACC15', dashArray: [6, 6], weight: 2 },
      pathOptions: { color: '#FACC15', fillOpacity: 0.15 }
    });
    return true;
  }

  function pontosDesenho() {
    try { return map.pm.Draw.Polygon._layer.getLatLngs().length; } catch (e) { return 0; }
  }

  function concluirDesenho() {
    if (!desenhando) return false;
    if (pontosDesenho() < 3) return false;
    try { map.pm.Draw.Polygon._finishShape(); } catch (e) { return false; }
    return true;
  }

  function desfazerPonto() {
    try { map.pm.Draw.Polygon._removeLastVertex(); return true; } catch (e) { return false; }
  }

  function cancelarDesenho() {
    if (map && map.pm) map.pm.disableDraw();
    desenhando = false;
  }

  function aoCriarPoligono(e) {
    const pts = e.layer.getLatLngs()[0].map((ll) => [arred(ll.lat), arred(ll.lng)]);
    map.removeLayer(e.layer);
    map.pm.disableDraw();
    desenhando = false;
    if (cb.aoCriarArea) cb.aoCriarArea(pts);
  }

  function editarContorno(id) {
    const p = poligonos.get(id);
    if (!p || !p.pm) return false;
    editando = id;
    p.closeTooltip();
    p.setStyle({ dashArray: null, weight: 3 });
    p.pm.enable({ allowSelfIntersection: false, snappable: false });
    return true;
  }

  function terminarEdicao(salvar) {
    const p = editando && poligonos.get(editando);
    const id = editando;
    editando = null;
    if (!p) return null;
    p.pm.disable();
    if (!salvar) return null;
    return { id, pontos: p.getLatLngs()[0].map((ll) => [arred(ll.lat), arred(ll.lng)]) };
  }

  const estaDesenhando = () => desenhando;
  const estaEditando = () => !!editando;

  /* ---------- GPS ---------- */
  function iniciarGPS() {
    if (!map) return;
    gps.ativo = true; gps.primeiro = true;
    map.locate({ watch: true, enableHighAccuracy: true, setView: false, maximumAge: 5000, timeout: 20000 });
  }

  function pararGPS() {
    gps.ativo = false;
    if (map) map.stopLocate();
    if (gps.ponto) { gps.ponto.remove(); gps.ponto = null; }
    if (gps.circulo) { gps.circulo.remove(); gps.circulo = null; }
    gps.ultimo = null;
  }

  function aoAcharLocal(e) {
    if (!gps.ativo) return;
    const pos = { lat: arred(e.latlng.lat), lng: arred(e.latlng.lng), precisao: Math.round(e.accuracy) };
    gps.ultimo = pos;
    if (!gps.circulo) {
      gps.circulo = L.circle(e.latlng, { radius: e.accuracy, color: '#1E5AA8', weight: 1, fillColor: '#3B82F6', fillOpacity: 0.12, interactive: false }).addTo(map);
      gps.ponto = L.marker(e.latlng, {
        icon: L.divIcon({ className: 'gps-wrap', html: '<span class="gps-ponto"></span>', iconSize: [22, 22] }),
        zIndexOffset: 2000, keyboard: false
      }).addTo(map);
      gps.ponto.on('click', (ev) => { L.DomEvent.stopPropagation(ev); if (cb.aoClicarGPS) cb.aoClicarGPS(gps.ultimo); });
    } else {
      gps.circulo.setLatLng(e.latlng).setRadius(e.accuracy);
      gps.ponto.setLatLng(e.latlng);
    }
    if (gps.primeiro) {
      gps.primeiro = false;
      map.flyTo(e.latlng, Math.max(map.getZoom(), 19), { duration: 0.8 });
    }
    if (cb.aoGPS) cb.aoGPS(pos);
  }

  const posicaoGPS = () => gps.ultimo;
  const gpsAtivo = () => gps.ativo;

  return {
    disponivel, montar, alternarCamada, camada, renderizar, definirFiltros, marcarSelecionado, focar, irPara, inicio,
    zoomMais, zoomMenos, armar, desarmar, renderAreas, marcarArea, focarArea, dentro,
    iniciarDesenho, concluirDesenho, cancelarDesenho, desfazerPonto, pontosDesenho, editarContorno, terminarEdicao, estaDesenhando, estaEditando,
    iniciarGPS, pararGPS, posicaoGPS, gpsAtivo
  };
})();
