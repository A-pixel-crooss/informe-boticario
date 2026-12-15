/**
 * Conexión entre la hoja «Seguimiento Boticario» y el informe de servicios.
 * doGet  → el informe lee la base y las anotaciones.
 * doPost → el informe (versión interna) escribe en la hoja; exige la clave de edición.
 *
 * @OnlyCurrentDoc
 */
const H_BASE = 'Base', H_SEG = 'Seguimiento', H_DET = 'Detalle informe', H_CUA = 'Cuadre por semana';
const COLS_BASE = ['Id','Guia','Estado','Centro comercial','Fecha','Ciudad','Peso [Kg]','Novedad','Descripcion de novedad','Diferencia en metros al cierre','Cantidad de Imagenes','Tipo canal','Fecha de creacion','Tiempo de promesa','asignado','recolectado','en_bodega','despacho_nacional','transito_nacional','por_ingreso_bodega','en_bodega_destino','re_negociacion','por_distribuir','en_distribucion','devolucion','consolidado_devolucion','transito_nacional_devolucion','por_ingreso_bodega_devolucion','bodega_devolucion','distribucion_devolucion','reprogramar','cancelado','bodega_no_entrega','investigacion','finalizado'];
const COLS_PLAT = { 'Fecha servicio':'Fecha', 'Ciudad':'Ciudad', 'Estado en plataforma':'Estado', 'Novedad en plataforma':'Novedad', 'Descripción en plataforma':'Descripcion de novedad' };
const COLS_EQUIPO = ['Estado del seguimiento','Encargado','Fecha compromiso'];
const COLS_ANN = ['Clasificación','Motivo clasificación','Fecha manual','Trazabilidad · tipo','Trazabilidad · detalle','Responsable','Fecha registro','No afecta indicador','Nota'];
const COLS_SEG = ['Guia'].concat(Object.keys(COLS_PLAT), ['Por qué está aquí'], COLS_EQUIPO, COLS_ANN);

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Informe Boticario').addItem('Ver clave de edición', 'verClave').addItem('Actualizar detalle y cuadre', 'actualizarVistas').addItem('Preparar hoja', 'prepararHoja').addToUi();
}
function clave_() {
  const p = PropertiesService.getScriptProperties();
  let k = p.getProperty('CLAVE');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '').slice(0, 16); p.setProperty('CLAVE', k); }
  return k;
}
function verClave() {
  SpreadsheetApp.getUi().alert('Clave de edición', clave_() + '\n\nEl informe la pide una sola vez por computador. Compártala solo con quien deba editar.', SpreadsheetApp.getUi().ButtonSet.OK);
}
/** Crea lo que falte. No borra datos. */
function prepararHoja() {
  hoja_(H_SEG, COLS_SEG); hoja_(H_BASE, COLS_BASE); clave_(); actualizarVistas(); listas_();
}
function hoja_(nombre, cols) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(nombre);
  if (!h) h = ss.insertSheet(nombre);
  if (!h.getLastRow()) { h.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold'); h.setFrozenRows(1); }
  return h;
}
function txt_(v, tz) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') { const s = Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm:ss'); return s.slice(11) === '00:00:00' ? s.slice(0, 10) : s; }
  return String(v).trim();
}
function leer_(nombre, cols) {
  const h = hoja_(nombre, cols), tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const v = h.getDataRange().getValues(), head = v[0].map(x => String(x).trim());
  return { h: h, head: head, rows: v.slice(1).map(r => r.map(x => txt_(x, tz))) };
}
function solo_(t, cols) {
  const ix = cols.map(c => t.head.indexOf(c)), g = t.head.indexOf('Guia');
  return { cols: cols, rows: t.rows.filter(r => r[g]).map(r => ix.map(i => i < 0 ? '' : r[i])) };
}
/* Evita que un texto que empieza por «=» o «+» se convierta en fórmula */
const seguro_ = v => /^[=+]/.test(String(v === null || v === undefined ? '' : v)) ? "'" + v : (v === null || v === undefined ? '' : v);
const json_ = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

function doGet() {
  try { return json_({ ok: true, base: solo_(leer_(H_BASE, COLS_BASE), COLS_BASE), seg: solo_(leer_(H_SEG, COLS_SEG), ['Guia'].concat(COLS_ANN)) }); }
  catch (e) { return json_({ ok: false, error: String(e.message || e) }); }
}
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const p = JSON.parse(e.postData.contents);
    if (p.clave !== clave_()) return json_({ ok: false, error: 'clave' });
    lock.waitLock(30000);
    const r = { ok: true, base: 0, ann: 0, seg: 0 };
    if (p.base && p.base.length) r.base = escribirBase_(p);
    if (p.ann) r.ann = escribirAnn_(p.ann);
    if (p.seg && p.seg.length) r.seg = agregarSeg_(p.seg);
    if (r.base || r.ann || r.seg) contexto_();
    if (r.base || r.ann || r.seg) { try { actualizarVistas(); } catch (x) { r.aviso = 'Detalle sin actualizar: ' + x.message; } }
    SpreadsheetApp.flush();
    return json_(r);
  } catch (err) { return json_({ ok: false, error: String(err.message || err) }); }
  finally { try { lock.releaseLock(); } catch (x) {} }
}
/* Reemplaza las fechas que cubre la carga y conserva el resto; una guía que cambió de fecha se actualiza por Id */
function escribirBase_(p) {
  const t = leer_(H_BASE, COLS_BASE), n = t.head.length, iId = t.head.indexOf('Id'), iF = t.head.indexOf('Fecha');
  const nuevos = {}; p.base.forEach(o => { nuevos[String(o.Id)] = o; });
  const prev = {}; t.rows.forEach(r => { prev[r[iId]] = r; });
  const out = t.rows.filter(r => r[iId] && !p.todo && !nuevos[r[iId]] && !(p.desde && r[iF].slice(0, 10) >= p.desde && r[iF].slice(0, 10) <= p.hasta));
  Object.keys(nuevos).forEach(id => { const o = nuevos[id], a = prev[id]; out.push(t.head.map((c, i) => COLS_BASE.indexOf(c) >= 0 ? (o[c] === undefined ? '' : o[c]) : (a ? a[i] : ''))); });
  out.sort((a, b) => a[iF] < b[iF] ? -1 : a[iF] > b[iF] ? 1 : 0);
  crecer_(t.h, out.length + 1);
  t.h.getRange(2, 1, out.length, n).setNumberFormat('@').setValues(out.map(r => r.map(seguro_)));
  const sobra = t.rows.length - out.length;
  if (sobra > 0) t.h.getRange(2 + out.length, 1, sobra, n).clearContent();
  return p.base.length;
}
/* ann: { guia: {Clasificación:…, …} | null }  (null = quitar la anotación) */
function escribirAnn_(ann) {
  const t = leer_(H_SEG, COLS_SEG), g = t.head.indexOf('Guia'), fila = {};
  t.rows.forEach((r, i) => { if (r[g]) fila[r[g]] = i + 2; });
  let fin = t.rows.length + 2; 
  Object.keys(ann).forEach(k => {
    const a = ann[k] || {}; let f = fila[k];
    if (!f) { if (!ann[k]) return; f = fin++; crecer_(t.h, f); fila[k] = f; t.h.getRange(f, g + 1).setNumberFormat('@').setValue(k); poner_(t, f, 'Estado del seguimiento', 'Pendiente'); poner_(t, f, 'Por qué está aquí', 'Anotada desde el informe'); }
    COLS_ANN.forEach(c => poner_(t, f, c, a[c] || ''));
    const eq = a['Estado del seguimiento']; if (['Pendiente','En gestión','Esperando cliente','Cerrado'].indexOf(eq) >= 0) poner_(t, f, 'Estado del seguimiento', eq);
  });
  return Object.keys(ann).length;
}
function poner_(t, f, c, v) { const i = t.head.indexOf(c); if (i >= 0) t.h.getRange(f, i + 1).setNumberFormat('@').setValue(seguro_(v)); }
/* Guías nuevas que necesitan seguimiento: se agregan si no están; lo que ya llenó el equipo no se toca */
function agregarSeg_(seg) {
  const t = leer_(H_SEG, COLS_SEG), g = t.head.indexOf('Guia'), ya = {}; t.rows.forEach(r => { ya[r[g]] = 1; });
  const add = seg.filter(s => !ya[s.guia]); if (!add.length) return 0;
  const filas = add.map(s => t.head.map(c => c === 'Guia' ? s.guia : c === 'Por qué está aquí' ? s.motivo : c === 'Estado del seguimiento' ? 'Pendiente' : ''));
  crecer_(t.h, t.rows.length + 1 + filas.length);
  t.h.getRange(t.rows.length + 2, 1, filas.length, t.head.length).setNumberFormat('@').setValues(filas);
  return filas.length;
}
/* Refresca en Seguimiento los datos que vienen de la plataforma */
function contexto_() {
  const b = leer_(H_BASE, COLS_BASE), t = leer_(H_SEG, COLS_SEG); if (!t.rows.length) return;
  const bG = b.head.indexOf('Guia'), bI = b.head.indexOf('Id'), g = t.head.indexOf('Guia'), m = {};
  /* Guía repetida: vale el registro finalizado; si no, el más reciente (igual que el informe) */
  const bF = b.head.indexOf('finalizado');
  b.rows.forEach(r => { const x = m[r[bG]]; if (!x || (!!r[bF] !== !!x[bF] ? !!r[bF] : Number(r[bI]) >= Number(x[bI]))) m[r[bG]] = r; });
  Object.keys(COLS_PLAT).forEach(c => {
    const i = t.head.indexOf(c), j = b.head.indexOf(COLS_PLAT[c]); if (i < 0) return;
    t.h.getRange(2, i + 1, t.rows.length, 1).setNumberFormat('@').setValues(t.rows.map(r => { const x = m[r[g]]; return [seguro_(x ? (c === 'Fecha servicio' ? x[j].slice(0, 10) : x[j]) : r[i])]; }));
  });
}
/* Agrega filas a la pestaña si no alcanzan */
function crecer_(h, filas) { const m = h.getMaxRows(); if (m < filas) h.insertRowsAfter(m, filas - m); }

/* ===== Vistas: qué guías cuentan en el informe y cuáles no =====
   «Detalle informe»: una fila por guía. «Cuadre por semana»: el conteo de cada corte. Se calculan con las mismas reglas del informe. */
const COLS_DET = ['Guia','Fecha servicio','Corte semana','Ciudad','¿Cuenta en el informe?','Por qué no cuenta','Resultado en el informe','Performance','Estado en plataforma','Novedad en plataforma','Descripción en plataforma','Fecha de entrega o cierre','Fecha límite','Clasificación manual','Seguimiento del equipo'];
const COLS_CUA = ['Corte semana','Guías en la base','Cuentan en el informe (tramitadas)','No cuentan','Sin iniciar gestión','Bodega no entrega / no recolectada','En espera del cliente','En devolución','Entregadas','Finalizadas con novedad','Pendientes','A tiempo','Medidas en performance','Performance','En «Seguimiento»','Excluidas («No contar»)'];
function objetos_(t) { return t.rows.filter(r => r.join('')).map(r => { const o = {}; t.head.forEach((c, i) => { o[c] = r[i]; }); return o; }); }
function vistas_() {
  const seg = objetos_(leer_(H_SEG, COLS_SEG)), ann = seg.map(o => { const a = { Guia: o.Guia }; COLS_ANN.forEach(c => { a[c] = o[c] || ''; }); return a; });
  const m = calcular_(objetos_(leer_(H_BASE, COLS_BASE)), ann), eq = {}, sem = {};
  seg.forEach(o => { if (o.Guia) eq[o.Guia] = o['Estado del seguimiento'] || 'Sin estado'; });
  const filas = m.ALL.slice().sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.g < b.g ? -1 : 1).map(x => {
    const k = x.exc ? 'exc' : x.notr ? 'bne' : x.esp ? 'esp' : x.dev ? 'dev' : x.sinIni ? 'sin' : '', s = m.semana(x.fecha);
    const porque = { exc: 'Excluida por la operación: ' + x.exc, bne: 'No tramitada: ' + x.notr, esp: 'En espera del cliente: ' + x.esp, dev: x.devF ? 'Devuelta al cliente el ' + m.iso(x.devF).slice(0, 10) + ': ' + x.dev : 'En proceso de devolución: ' + x.dev, sin: 'Sin iniciar gestión: aún no tiene asignación ni recolección' }[k] || '';
    const pend = !x.f && x.res !== 'Cancelado', perf = k || !x.promised ? 'No aplica' : x.res === 'Cumple' ? 'A tiempo' : 'Fuera de tiempo';
    const res = k ? 'No cuenta' : x.entregado ? 'Entregada' : x.f ? 'Finalizada con novedad' : x.res === 'Cancelado' ? 'Cancelada' : /investig/i.test(x.res) ? 'Pendiente · en investigación' : x.res === 'Vencido' ? 'Pendiente · vencida' : 'Pendiente · en término';
    const c = sem[s] = sem[s] || { f: x.fecha, n: 0, si: 0, exc: 0, sin: 0, bne: 0, esp: 0, dev: 0, ent: 0, nov: 0, pen: 0, ok: 0, med: 0, seg: 0 };
    if (x.fecha < c.f) c.f = x.fecha;
    c.n++; if (eq[x.g]) c.seg++;
    if (k) c[k]++; else { c.si++; if (x.entregado) c.ent++; else if (x.f) c.nov++; if (pend) c.pen++; if (x.promised) { c.med++; if (x.res === 'Cumple') c.ok++; } }
    return [x.g, x.fecha, s, x.ciudad, k ? 'No' : 'Sí', porque, res, perf, x.estado, x.r.Novedad || '', x.r['Descripcion de novedad'] || '', m.iso(x.f).slice(0, 16), m.iso(x.dl).slice(0, 16), (m.ann[x.g] || {}).c || '', eq[x.g] || 'No está'];
  });
  const fila = (n, c) => [n, c.n, c.si, c.n - c.si, c.sin, c.bne, c.esp, c.dev, c.ent, c.nov, c.pen, c.ok, c.med, c.med ? c.ok / c.med : '', c.seg, c.exc];
  const ks = Object.keys(sem).sort((a, b) => sem[a].f < sem[b].f ? 1 : -1), tot = {};
  ks.forEach(k => Object.keys(sem[k]).forEach(c => { if (c !== 'f') tot[c] = (tot[c] || 0) + sem[k][c]; }));
  return { filas: filas, cuadre: ks.map(k => fila(k, sem[k])).concat([fila('Total', tot)]) };
}
/* Menú «Actualizar detalle y cuadre»; también corre al guardar desde el informe y al editar «Seguimiento» */
function actualizarVistas() {
  const v = vistas_();
  volcar_(vista_(H_DET, COLS_DET), v.filas, true); volcar_(vista_(H_CUA, COLS_CUA), v.cuadre, false);
}
/* Escribe solo las filas que cambiaron */
function volcar_(h, filas, texto) {
  const n = filas[0].length, hay = Math.max(0, h.getLastRow() - 1), prev = hay ? h.getRange(2, 1, hay, n).getValues() : [];
  crecer_(h, filas.length + 1);
  const dif = []; filas.forEach((r, i) => { if (!prev[i] || prev[i].map(String).join('\u0001') !== r.map(String).join('\u0001')) dif.push(i); });
  const pon = (i, rs) => h.getRange(i + 2, 1, rs.length, n).setValues(texto ? rs.map(r => r.map(seguro_)) : rs);
  if (dif.length > 20) pon(0, filas); else dif.forEach(i => pon(i, [filas[i]]));
  if (hay > filas.length) h.getRange(filas.length + 2, 1, hay - filas.length, n).clearContent();
}
/* Crea la pestaña con su formato la primera vez */
function vista_(nombre, cols) {
  const ss = SpreadsheetApp.getActiveSpreadsheet(); let h = ss.getSheetByName(nombre); if (h) { columnas_(h, cols); return h; }
  const det = nombre === H_DET, n = cols.length;
  h = ss.insertSheet(nombre, det ? 1 : 2);
  h.getRange(1, 1, h.getMaxRows(), h.getMaxColumns()).setFontFamily('Arial').setFontSize(10).setVerticalAlignment('top');
  if (det) h.getRange(1, 1, h.getMaxRows(), n).setNumberFormat('@'); else { h.getRange('B2:O').setNumberFormat('0').setHorizontalAlignment('right'); h.getRange('N2:N').setNumberFormat('0.0%'); }
  h.getRange(1, 1, 1, n).setValues([cols]).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#2F4F3E').setWrap(true).setHorizontalAlignment('left').setVerticalAlignment('middle');
  h.setFrozenRows(1); h.setFrozenColumns(1);
  (det ? [85, 95, 185, 120, 95, 300, 190, 110, 130, 140, 260, 130, 130, 160, 130] : [190, 85, 130, 80, 95, 130, 100, 95, 90, 100, 90, 80, 100, 95, 110]).forEach((w, i) => h.setColumnWidth(i + 1, w));
  colores_(h, det);
  if (det) h.getRange(1, 1, h.getMaxRows(), n).createFilter();
  h.protect().setDescription('Se calcula sola; no editar').setWarningOnly(true);
  return h;
}
/* Agrega al final las columnas nuevas, con el formato de la anterior */
function columnas_(h, cols) {
  const hay = h.getRange(1, 1, 1, cols.length).getValues()[0];
  cols.forEach((c, i) => { if (i && !hay[i]) { const f = h.getMaxRows(); h.getRange(1, 1, f, 1).offset(0, i - 1).copyTo(h.getRange(1, i + 1, f, 1), { formatOnly: true }); h.getRange(1, i + 1).setValue(c); h.setColumnWidth(i + 1, h.getColumnWidth(i)); } });
}
/* Listas desplegables: Clasificación (Seguimiento) y ¿Cuenta en el informe? (Detalle informe) */
function listas_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName(H_SEG), d = ss.getSheetByName(H_DET);
  const lista = v => SpreadsheetApp.newDataValidation().requireValueInList(v, true).setAllowInvalid(true).build();
  const i = leer_(H_SEG, COLS_SEG).head.indexOf('Clasificación'); if (i >= 0) s.getRange(2, i + 1, s.getMaxRows() - 1, 1).setDataValidation(lista(CLASES));
  if (d) { const r = d.getRange(2, 5, d.getMaxRows() - 1, 1); r.setDataValidation(lista(['Sí', 'No'])); d.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(p => p.setUnprotectedRanges([r])); }
}
const CLASES = ['No contar','Espera cliente','Devolución','Entrega confirmada','No recolectada (CEDI)','Investigación manual','Ninguna'];
/* «¿Cuenta en el informe?» se puede cambiar en Detalle informe: No = excluir la guía; Sí = volver a contarla */
function marcarCuenta_(r) {
  if (r.getColumn() > 5 || r.getLastColumn() < 5 || r.getLastRow() < 2) return [];
  const h = r.getSheet(), f0 = Math.max(2, r.getRow()), n = r.getLastRow() - f0 + 1, av = [], hoy = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd');
  const v = h.getRange(f0, 1, n, 5).getValues(), t = leer_(H_SEG, COLS_SEG), g = t.head.indexOf('Guia'), iC = t.head.indexOf('Clasificación'); let fin = t.rows.length + 2;
  const fila = {}; t.rows.forEach((x, i) => { if (x[g]) fila[x[g]] = i; });
  v.forEach(x => {
    const gu = String(x[0]).trim(), no = /^no$/i.test(String(x[4]).trim()), si = /^s[ií]$/i.test(String(x[4]).trim()); if (!gu || !(no || si)) return;
    const i = fila[gu], c = i === undefined ? '' : t.rows[i][iC]; let f = i === undefined ? 0 : i + 2;
    if (no) {
      if (['No contar','Espera cliente','Devolución','No recolectada (CEDI)'].indexOf(c) >= 0) return;
      if (!f) { f = fin++; crecer_(t.h, f); t.h.getRange(f, g + 1).setNumberFormat('@').setValue(gu); poner_(t, f, 'Estado del seguimiento', 'Pendiente'); poner_(t, f, 'Por qué está aquí', 'Marcada «No» en Detalle informe'); }
      poner_(t, f, 'Clasificación', 'No contar'); poner_(t, f, 'Motivo clasificación', ''); poner_(t, f, 'Fecha manual', ''); poner_(t, f, 'Trazabilidad · tipo', 'Excluida del informe'); poner_(t, f, 'Fecha registro', hoy);
      av.push(gu + ': ya no cuenta. Escriba el motivo en Seguimiento.');
    } else if (c === 'No contar') {
      ['Clasificación','Motivo clasificación','Trazabilidad · tipo'].forEach(k => poner_(t, f, k, '')); av.push(gu + ': vuelve a contar.');
    } else if (c) av.push(gu + ': depende de su clasificación («' + c + '»); cámbiela en Seguimiento.');
  });
  return av;
}
function colores_(h, det) {
  const R = SpreadsheetApp.newConditionalFormatRule, r = (b, bg, a) => b.setBackground(bg).setRanges([h.getRange(a)]).build();
  h.setConditionalFormatRules(det ? [
    r(R().whenFormulaSatisfied('=$E2="No"'), '#E3E3E3', 'A2:O'), r(R().whenTextEqualTo('Fuera de tiempo'), '#F8D7DA', 'H2:H'), r(R().whenTextEqualTo('A tiempo'), '#D5E8D4', 'H2:H'),
    r(R().whenTextStartsWith('Pendiente'), '#FFE699', 'G2:G'), r(R().whenTextStartsWith('Finalizada'), '#FCE4D6', 'G2:G')
  ] : [r(R().whenFormulaSatisfied('=$A2="Total"').setBold(true), '#FFE699', 'A2:O')]);
}
function onEdit(e) {
  const n = e && e.range ? e.range.getSheet().getName() : ''; if (n !== H_SEG && n !== H_DET) return;
  const lock = LockService.getDocumentLock(); if (!lock.tryLock(8000)) return;
  try {
    const av = n === H_DET ? marcarCuenta_(e.range) : []; if (av.length) contexto_();
    actualizarVistas(); if (av.length) SpreadsheetApp.getActiveSpreadsheet().toast(av.slice(0, 4).join('\n'), 'Informe Boticario', 8);
  } finally { lock.releaseLock(); }
}

/* >>> REGLAS DEL INFORME (copiadas de index.html con generar_codigo.py; no editar aquí) */
function calcular_(base, seg) {
const LEAD_TIME_H=24;          /* Tarifa oBoticário: prazo de entrega 24 h (todas las ciudades de la tarifa) */
const DIAS_SIN_MOV=3;          /* máximo días hábiles sin movimiento tras la recolección */
const DELIV=/entregad|entrega sin|entredga|sin\s*nove|^ok\b/i;
const RE_CC=/(^|[^a-z0-9])(c\.?\s?c\.?|centro\s+comercial)(\s|$)/i;
const esCC=r=>r['Tipo canal']=='NL'||r['Centro comercial']=='Sí';
let ANN={};
const ESPERA_CLIENTE={},DEVOLUCION={},DEVUELTA={},EXCLUIDA={},INVESTIGACION_MANUAL={},ENTREGA_MANUAL={},ENTREGA_CONFIRMADA={},NO_RECOLECTADAS={},NOVEDADES={};
const normTxt=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
function catOf(s){s=normTxt(s);if(!s)return undefined;if(/^(ninguna|ninguno|sin clasificacion|-|quitar)$/.test(s))return '';
  if(/no contar|exclui/.test(s))return 'No contar';if(/espera/.test(s))return 'Espera cliente';if(/devol/.test(s))return 'Devolución';if(/recolect|cedi/.test(s))return 'No recolectada (CEDI)';
  if(/entrega/.test(s))return 'Entrega confirmada';if(/investig/.test(s))return 'Investigación manual';return null}
function buildAnn(){[ESPERA_CLIENTE,DEVOLUCION,DEVUELTA,EXCLUIDA,INVESTIGACION_MANUAL,ENTREGA_MANUAL,ENTREGA_CONFIRMADA,NO_RECOLECTADAS,NOVEDADES].forEach(o=>Object.keys(o).forEach(k=>delete o[k]));
  Object.entries(ANN).forEach(([g,a])=>{const c=a.c||'',m=a.m||a.detalle||c;
    if(c=='No contar')EXCLUIDA[g]=a.m||'motivo por indicar';else if(c=='Espera cliente')ESPERA_CLIENTE[g]=m;else if(c=='Devolución'){DEVOLUCION[g]=m;if(a.fm)DEVUELTA[g]=a.fm}
    else if(c=='Entrega confirmada'){ENTREGA_CONFIRMADA[g]=m;if(a.fm)ENTREGA_MANUAL[g]=a.fm}
    else if(c=='No recolectada (CEDI)')NO_RECOLECTADAS[g]=m;else if(c=='Investigación manual'&&a.fm)INVESTIGACION_MANUAL[g]=a.fm;
    if(a.tipo||a.detalle){const n={tipo:a.tipo||c||'Anotación',detalle:a.detalle||'',responsable:a.responsable||'',registro:a.registro||''};if(a.noAfecta)n.noAfecta=true;if(a.nota)n.nota=a.nota;NOVEDADES[g]=n}})}
const DATE_COLS=['Fecha','Fecha de creacion','Tiempo de promesa','asignado','recolectado','en_bodega','despacho_nacional','transito_nacional','por_ingreso_bodega','en_bodega_destino','re_negociacion','por_distribuir','en_distribucion','devolucion','consolidado_devolucion','transito_nacional_devolucion','por_ingreso_bodega_devolucion','bodega_devolucion','distribucion_devolucion','reprogramar','cancelado','bodega_no_entrega','investigacion','finalizado'];
/* Nombre y dirección del cliente no se guardan: el informe solo necesita saber si la entrega es en centro comercial */
const KEEP=['Id','Guia','Estado','Centro comercial','Fecha','Ciudad','Peso [Kg]','Novedad','Descripcion de novedad','Diferencia en metros al cierre','Cantidad de Imagenes','Tipo canal',...DATE_COLS.filter(k=>k!='Fecha')];
const p2=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const fdt=d=>d?p2(d.getDate())+'/'+p2(d.getMonth()+1)+' '+p2(d.getHours())+':'+p2(d.getMinutes()):'–';
const MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const fday=s=>{if(!s)return '–';const [y,m,d]=s.split('-');return d+'-'+MES[+m-1]};
function pd(s){if(!s)return null;if(s instanceof Date)return s;s=String(s).trim();
  let m=s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if(m)return new Date(+m[1],m[2]-1,+m[3],+(m[4]||0),+(m[5]||0),+(m[6]||0));
  m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if(m)return new Date(+m[3],m[2]-1,+m[1],+(m[4]||0),+(m[5]||0),+(m[6]||0));return null}
const iso=d=>d?key(d)+' '+p2(d.getHours())+':'+p2(d.getMinutes())+':'+p2(d.getSeconds()):'';
/* Calendario: no se cuentan domingos ni festivos de Colombia */
const hC={};
function easter(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=((h+l-7*m+114)%31)+1;return new Date(y,mo-1,da)}
function hol(y){if(hC[y])return hC[y];const s=new Set(),add=d=>s.add(key(d)),mon=d=>{const w=d.getDay();if(w!==1)d.setDate(d.getDate()+((8-w)%7));return d};
  [[0,1],[4,1],[6,20],[7,7],[11,8],[11,25]].forEach(([m,d])=>add(new Date(y,m,d)));
  [[0,6],[2,19],[5,29],[7,15],[9,12],[10,1],[10,11]].forEach(([m,d])=>add(mon(new Date(y,m,d))));
  const e=easter(y);[-3,-2].forEach(o=>{const d=new Date(e);d.setDate(d.getDate()+o);add(d)});[43,64,71].forEach(o=>{const d=new Date(e);d.setDate(d.getDate()+o);add(mon(d))});
  return hC[y]=s}
const isWork=d=>d.getDay()!==0&&!hol(d.getFullYear()).has(key(d));
const SAB_HASTA=12;   /* el sábado cuenta hasta el mediodía */
function dayWin(c){const d0=new Date(c.getFullYear(),c.getMonth(),c.getDate());if(!isWork(d0))return null;
  const e=d0.getDay()===6?new Date(d0.getFullYear(),d0.getMonth(),d0.getDate(),SAB_HASTA):new Date(d0.getFullYear(),d0.getMonth(),d0.getDate()+1);return [d0,e]}
function workMs(a,b){if(!a||!b||b<=a)return 0;let t=0,c=new Date(a);
  while(c<b){const n=new Date(c.getFullYear(),c.getMonth(),c.getDate()+1),w=dayWin(c);if(w){const s0=Math.max(c,w[0]),e0=Math.min(b,w[1]);if(e0>s0)t+=e0-s0}c=n}return t}
/* Promesa 24 h: el reloj inicia a las 8:00 del día hábil siguiente a la recolección (lunes a sábado; el sábado cuenta hasta el mediodía; sin domingos ni festivos) */
const HORA_INICIO=8;
function clockStart(a){const c=new Date(a.getFullYear(),a.getMonth(),a.getDate());do{c.setDate(c.getDate()+1)}while(!isWork(c));c.setHours(HORA_INICIO,0,0,0);return c}
function addWork(a,ms){let c=new Date(a),left=ms;for(let k=0;k<400&&left>0;k++){const w=dayWin(c),n=new Date(c.getFullYear(),c.getMonth(),c.getDate()+1);
  if(w&&c<w[1]){const s0=c>w[0]?c:w[0],room=w[1]-s0;if(left<=room)return new Date(s0.getTime()+left);left-=room}c=n}return c}
const deadline=a=>addWork(clockStart(a),LEAD_TIME_H*3600000);
function fdur(ms){if(ms==null)return '–';const m=Math.round(ms/60000),d=Math.floor(m/1440),h=Math.floor(m%1440/60),mi=m%60;return (d?d+' d ':'')+h+' h'+(d?'':' '+p2(mi)+' m')}
const title=s=>String(s||'').toLowerCase().replace(/(^|\s)\S/g,c=>c.toUpperCase());
const pct=(a,b)=>b?(Math.round(a*1000/b)/10).toString().replace('.',',')+'%':'–';
const pctN=(a,b)=>b?a*100/b:null;
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const ANN_COLS={c:['clasificacion'],m:['motivo clasificacion','motivo'],fm:['fecha manual (cierre/investigacion)','fecha manual'],
  seg:['anotacion','anotaciones'],detalle:['trazabilidad · detalle','trazabilidad detalle'],tipo:['trazabilidad · tipo','trazabilidad tipo','tipo anotacion'],
  responsable:['responsable'],registro:['fecha registro'],noAfecta:['no afecta indicador','no afecta'],nota:['nota']};
const xlDate=v=>{const d=new Date(Math.round((+v-25569)*86400000));return iso(new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds()))};
function readAnn(rows){const hs=Object.keys(rows[0]||{}),map={};
  Object.entries(ANN_COLS).forEach(([f,names])=>{const h=hs.find(h=>names.includes(normTxt(h)));if(h)map[f]=h});
  const res={n:0,bad:[]};if(!Object.keys(map).length)return res;
  rows.forEach(r=>{const g=String(r.Guia||'').trim();if(!g)return;const up={};
    Object.entries(map).forEach(([f,h])=>{let v=String(r[h]??'').trim();if(!v)return;
      if(f=='c'){const c=catOf(v);if(c==null){res.bad.push(g+': «'+v+'»');return}v=c}
      else if(f=='noAfecta')v=/^(si|sí|s|x|1|true|verdadero)$/i.test(v);
      else if((f=='fm'||f=='registro')){if(/^\d{5}(\.\d+)?$/.test(v))v=xlDate(v);else{const d=pd(v);if(d)v=f=='registro'?key(d):iso(d)}}
      up[f]=v});
    const prev=ANN[g]||{};if(up.seg){const h=up.detalle||prev.detalle||'';up.detalle=!h?up.seg:h.includes(up.seg)?h:h+' '+up.seg;delete up.seg}  /* «Anotación» se suma a la historia; «Trazabilidad · detalle» la reemplaza completa */
    if(Object.keys(up).length){ANN[g]={...prev,...up};res.n++}});
  buildAnn();return res}
function normRow(r){if(!r['Centro comercial']&&RE_CC.test(r.Direccion||''))r={...r,'Centro comercial':'Sí'};const o={};KEEP.forEach(k=>{let v=r[k]??'';if(DATE_COLS.includes(k)&&v){const d=pd(v);v=d?iso(d):''}o[k]=String(v).trim()});o.Fecha=o.Fecha?o.Fecha.slice(0,10):'';return o}
const MILES=[['asignado','Asignado'],['recolectado','Recolectado'],['en_bodega','En bodega'],['por_distribuir','Por distribuir'],['en_distribucion','En distribución'],['reprogramar','Reprogramar'],['devolucion','Devolución'],['bodega_no_entrega','Bodega no entrega'],['investigacion','Investigación'],['cancelado','Cancelado'],['finalizado','Finalizado']];
let RAW=[],MES_SEL='',SEM_SEL='',SEM0='';
const lunK=s=>{const d=pd(s);if(!d)return '';d.setDate(d.getDate()-((d.getDay()+6)%7));return key(d)};
const semN=w=>SEM0?Math.round((pd(w)-pd(SEM0))/604800000)+1:1;
const semFin=w=>{const d=pd(w);d.setDate(d.getDate()+6);return key(d)};
const semLab=w=>'Semana '+semN(w)+' · '+fday(w)+' a '+fday(semFin(w));
const better=(x,y)=>{const fx=!!x.finalizado,fy=!!y.finalizado;if(fx!==fy)return fx?x:y;return (+y.Id||0)>=(+x.Id||0)?y:x};
function mergeRow(x,y){const p=better(x,y),o=p===x?y:x,r={...p};r._ids=[...new Set([...(x._ids||[x.Id]),...(y._ids||[y.Id])])];r._n=(x._n||1)+(y._n||1);
  MILES.map(m=>m[0]).filter(k=>k!='finalizado').forEach(k=>{if(o[k]&&(!r[k]||o[k]<r[k]))r[k]=o[k]});
  if(o.Novedad&&!r.Novedad)r.Novedad=o.Novedad;return r}
function dedupe(list){const m=new Map();list.forEach(r=>{const k=r.Guia||r.Id;m.set(k,m.has(k)?mergeRow(m.get(k),r):{...r,_ids:[r.Id],_n:1})});return [...m.values()]}
const START=[['recolectado','Recolección'],['en_bodega','Bodega'],['asignado','Asignado']];
const POST_BNE=[['recolectado','Recolección'],['asignado','Asignación'],['en_bodega','Bodega'],['por_distribuir','Distribución'],['en_distribucion','Distribución']];
function startOf(r){const bne=pd(r.bodega_no_entrega);
  /* Guía con primera visita «Bodega no entrega»: el intento fallido no cuenta; el tiempo inicia con el nuevo proceso de entrega
     (recolección o asignación posterior; si no existen, ingreso a bodega o salida a distribución posterior) */
  if(bne){for(const [k,l] of POST_BNE){const d=pd(r[k]);if(d&&d>bne)return {d,src:l+' (tras BNE)'}}}
  for(const [k,l] of START){const d=pd(r[k]);if(d)return {d,src:l}}
  const d=pd(r.en_distribucion)||pd(r.por_distribuir);return d?{d,src:'Distribución'}:{d:null,src:'Sin dato'}}
function corteOf(rows){let m=null;rows.forEach(r=>DATE_COLS.forEach(k=>{if(k=='Fecha'||k=='Fecha de creacion'||k=='Tiempo de promesa')return;const d=pd(r[k]);if(d&&(!m||d>m))m=d}));return m||new Date()}

function model(){
  const C=corteOf(RAW);
  let ALL=dedupe(RAW).map(r=>{
    const g=(r.Guia||'').trim(),f=pd(r.finalizado)||(ENTREGA_MANUAL[g]?pd(ENTREGA_MANUAL[g]):null),inv=pd(r.investigacion)||(INVESTIGACION_MANUAL[g]?pd(INVESTIGACION_MANUAL[g]):null),bne=pd(r.bodega_no_entrega);
    const st=startOf(r),cs=st.d?clockStart(st.d):null,dl=st.d?deadline(st.d):null;
    const nov=r.Novedad||'',desc=r['Descripcion de novedad']||'';
    const conf=!!(f&&ENTREGA_CONFIRMADA[g]);const entregado=conf||!!f&&(DELIV.test(desc.trim())||(/sin novedad/i.test(nov)&&!/parcial/i.test(nov)));
    const man=NOVEDADES[g]||null,cli=!!(man&&man.noAfecta);
    const estado=r.Estado||'';
    const postBne=!!bne&&['recolectado','en_bodega','asignado','por_distribuir','en_distribucion'].some(k=>{const d=pd(r[k]);return d&&d>bne});
    const exc=EXCLUIDA[g]||null;   /* la operación decidió no contarla: manda sobre todo lo demás */
    const esp=entregado||exc?null:(ESPERA_CLIENTE[g]||null);const dev=entregado||exc?null:(DEVOLUCION[g]||null);
    /* Devolución con fecha (manual, o cierre de la plataforma como devolución) = ya devuelta al cliente; sin fecha = en proceso */
    const devF=dev?(pd(DEVUELTA[g])||(/devol/i.test(nov+' '+desc)?f:null)):null;
    const notr=f||exc?null:(NO_RECOLECTADAS[g]||((bne&&!postBne)||/bodega no entrega/i.test(estado)&&!postBne?'Bodega no entrega (estado final)':null));
    /* Guía creada que aún no inicia gestión (sin asignación, recolección, bodega ni distribución): no cuenta como tramitada */
    const sinIni=!f&&!notr&&!exc&&!['asignado','recolectado','en_bodega','por_distribuir','en_distribucion','investigacion','bodega_no_entrega'].some(k=>r[k]);
    /* Si la guía pasó por investigación (p. ej. dirección) y luego se entregó, el tiempo se cuenta hasta la investigación */
    const invStop=!!(f&&inv&&inv<f&&st.d&&inv>st.d);const fin=invStop?inv:f;
    let res;
    if(/cancel/i.test(estado))res='Cancelado';
    else if(cli&&f)res='Cumple';
    else if(f&&esCC(r))res='Cumple';
    else if(f)res=(dl&&fin<=dl)?'Cumple':'No cumple';
    /* Investigación abierta (dirección): no cuenta para el indicador de cumplimiento hasta que se cierre */
    else if(inv)res='Excluida · investigación';
    else res=(dl&&C>dl)?'Vencido':'En término';
    let tipo;
    if(entregado)tipo='Entregado';
    else if(f)tipo='Finalizado con novedad';
    else if(inv)tipo='Novedad · Investigación';
    
    else tipo='En curso';
    const mov=conf?null:movOf(r,f,C,notr);
    const dm=r['Diferencia en metros al cierre'];const dmN=dm===''?null:+dm;
    const ref=pd(r.en_distribucion)||pd(r.por_distribuir)||pd(r.Fecha);
    return {r,g,f,inv,bne,postBne,exc,esp,dev,devF,conf,cc:esCC(r),sinIni,cre:pd(r['Fecha de creacion']),st,cs,dl,res,tipo,entregado,man,cli,notr,estado,mov,dmN,imgs:+(r['Cantidad de Imagenes']||0),
      sameDay:!!(f&&ref&&key(f)===key(ref)),fecha:r.Fecha,mes:(r.Fecha||'').slice(0,7),ciudad:title(r.Ciudad||'Sin ciudad'),
      tot:(cs&&f)?Math.max(0,workMs(cs,fin)):null,hito:(st.d&&f)?fin-st.d:null,invStop,fin,
      ges:!!f,promised:!!f||res=='Vencido'}});
  if(MES_SEL)ALL=ALL.filter(x=>x.mes==MES_SEL);
  if(SEM_SEL)ALL=ALL.filter(x=>x.fecha&&lunK(x.fecha)==SEM_SEL);
  return {C,ALL,EX:ALL.filter(x=>x.exc),D:ALL.filter(x=>!x.exc&&!x.notr&&!x.esp&&!x.dev&&!x.sinIni),NT:ALL.filter(x=>x.notr),ES:ALL.filter(x=>x.esp&&!x.notr),DV:ALL.filter(x=>x.dev&&!x.esp&&!x.notr),SI:ALL.filter(x=>x.sinIni&&!x.esp&&!x.dev)}}
/* Pedido sin movimiento: solo guías abiertas que no están en investigación */
const movAb=x=>x.mov&&x.mov.dias>DIAS_SIN_MOV&&x.mov.abierto&&!x.f&&!x.inv&&!/investig/i.test(x.estado);
/* Mayor intervalo sin movimiento (días hábiles) después de la recolección */
function movOf(r,f,C,notr){if(notr)return null;const pick=pd(r.recolectado)||pd(r.en_bodega);if(!pick)return null;
  const ts=MILES.map(m=>pd(r[m[0]])).filter(d=>d&&d>=pick).sort((a,b)=>a-b);if(!f)ts.push(C);
  const inv=pd(r.investigacion);
  let mx=0,a=null,b=null;for(let i=1;i<ts.length;i++){if(f&&inv&&+ts[i-1]===+inv)continue;const w=workMs(ts[i-1],ts[i]);if(w>mx){mx=w;a=ts[i-1];b=ts[i]}}
  return {ms:mx,dias:mx/86400000,desde:a,hasta:b,abierto:!f&&b===C}}
RAW=base.map(normRow).filter(r=>r.Guia);readAnn(seg);buildAnn();
const fs=RAW.map(r=>r.Fecha).filter(Boolean);SEM0=fs.length?lunK(fs.reduce((a,b)=>a<b?a:b)):'';
const m=model();m.semana=f=>f?semLab(lunK(f)):'Sin fecha';m.iso=iso;m.ann=ANN;return m}
/* <<< FIN REGLAS */
