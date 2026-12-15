/**
 * Conexión entre la hoja «Seguimiento Boticario» y el informe de servicios.
 * doGet  → el informe lee la base y las anotaciones.
 * doPost → el informe (versión interna) escribe en la hoja; exige la clave de edición.
 *
 * @OnlyCurrentDoc
 */
const H_BASE = 'Base', H_SEG = 'Seguimiento';
const COLS_BASE = ['Id','Guia','Estado','Centro comercial','Fecha','Ciudad','Peso [Kg]','Novedad','Descripcion de novedad','Diferencia en metros al cierre','Cantidad de Imagenes','Tipo canal','Fecha de creacion','Tiempo de promesa','asignado','recolectado','en_bodega','despacho_nacional','transito_nacional','por_ingreso_bodega','en_bodega_destino','re_negociacion','por_distribuir','en_distribucion','devolucion','consolidado_devolucion','transito_nacional_devolucion','por_ingreso_bodega_devolucion','bodega_devolucion','distribucion_devolucion','reprogramar','cancelado','bodega_no_entrega','investigacion','finalizado'];
const COLS_PLAT = { 'Fecha servicio':'Fecha', 'Ciudad':'Ciudad', 'Estado en plataforma':'Estado', 'Novedad en plataforma':'Novedad', 'Descripción en plataforma':'Descripcion de novedad' };
const COLS_EQUIPO = ['Estado del seguimiento','Encargado','Fecha compromiso'];
const COLS_ANN = ['Clasificación','Motivo clasificación','Fecha manual','Trazabilidad · tipo','Trazabilidad · detalle','Responsable','Fecha registro','No afecta indicador','Nota'];
const COLS_SEG = ['Guia'].concat(Object.keys(COLS_PLAT), ['Por qué está aquí'], COLS_EQUIPO, COLS_ANN);

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Informe Boticario').addItem('Ver clave de edición', 'verClave').addItem('Preparar hoja', 'prepararHoja').addToUi();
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
  hoja_(H_SEG, COLS_SEG); hoja_(H_BASE, COLS_BASE); clave_();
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
    if (!f) { if (!ann[k]) return; f = fin++; fila[k] = f; t.h.getRange(f, g + 1).setNumberFormat('@').setValue(k); poner_(t, f, 'Estado del seguimiento', 'Pendiente'); poner_(t, f, 'Por qué está aquí', 'Anotada desde el informe'); }
    COLS_ANN.forEach(c => poner_(t, f, c, a[c] || ''));
  });
  return Object.keys(ann).length;
}
function poner_(t, f, c, v) { const i = t.head.indexOf(c); if (i >= 0) t.h.getRange(f, i + 1).setNumberFormat('@').setValue(seguro_(v)); }
/* Guías nuevas que necesitan seguimiento: se agregan si no están; lo que ya llenó el equipo no se toca */
function agregarSeg_(seg) {
  const t = leer_(H_SEG, COLS_SEG), g = t.head.indexOf('Guia'), ya = {}; t.rows.forEach(r => { ya[r[g]] = 1; });
  const add = seg.filter(s => !ya[s.guia]); if (!add.length) return 0;
  const filas = add.map(s => t.head.map(c => c === 'Guia' ? s.guia : c === 'Por qué está aquí' ? s.motivo : c === 'Estado del seguimiento' ? 'Pendiente' : ''));
  t.h.getRange(t.rows.length + 2, 1, filas.length, t.head.length).setNumberFormat('@').setValues(filas);
  return filas.length;
}
/* Refresca en Seguimiento los datos que vienen de la plataforma */
function contexto_() {
  const b = leer_(H_BASE, COLS_BASE), t = leer_(H_SEG, COLS_SEG); if (!t.rows.length) return;
  const bG = b.head.indexOf('Guia'), bI = b.head.indexOf('Id'), g = t.head.indexOf('Guia'), m = {};
  b.rows.forEach(r => { const x = m[r[bG]]; if (!x || Number(r[bI]) >= Number(x[bI])) m[r[bG]] = r; });
  Object.keys(COLS_PLAT).forEach(c => {
    const i = t.head.indexOf(c), j = b.head.indexOf(COLS_PLAT[c]); if (i < 0) return;
    t.h.getRange(2, i + 1, t.rows.length, 1).setNumberFormat('@').setValues(t.rows.map(r => { const x = m[r[g]]; return [seguro_(x ? (c === 'Fecha servicio' ? x[j].slice(0, 10) : x[j]) : r[i])]; }));
  });
}
