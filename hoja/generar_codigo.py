"""Copia las reglas de cálculo de index.html a Codigo.gs, para que la hoja y el informe cuenten igual.
Uso: python hoja/generar_codigo.py   (después, pegar Codigo.gs en Apps Script y publicar una nueva versión)"""
import re, pathlib
aqui = pathlib.Path(__file__).resolve().parent
t = (aqui.parent / 'index.html').read_text(encoding='utf-8')
def tramo(a, b):
    i = t.index(a); return t[i:t.index(b, i)].rstrip()
def linea(a):
    i = t.index(a); return t[i:t.index('\n', i)]
partes = [
    linea('const LEAD_TIME_H='), linea('const DIAS_SIN_MOV='), linea('const DELIV='), linea('const RE_CC='), linea('const esCC='),
    'let ANN={};', tramo('const ESPERA_CLIENTE={}', 'buildAnn();\n'),
    tramo('const DATE_COLS=', '/* ================= Lectura de archivos'),
    tramo('const ANN_COLS=', 'function annCSV'), linea('function normRow'),
    linea('const MILES='), "let RAW=[],MES_SEL='',SEM_SEL='',SEM0='';", tramo('const lunK=', 'const MESES='),
    tramo('const better=', '/* ================= Render'),
]
ini, fin = '/* >>> REGLAS DEL INFORME (copiadas de index.html con generar_codigo.py; no editar aquí) */', '/* <<< FIN REGLAS */'
bloque = ini + '\nfunction calcular_(base, seg) {\n' + '\n'.join(partes) + """
RAW=base.map(normRow).filter(r=>r.Guia);readAnn(seg);buildAnn();
const fs=RAW.map(r=>r.Fecha).filter(Boolean);SEM0=fs.length?lunK(fs.reduce((a,b)=>a<b?a:b)):'';
const m=model();m.semana=f=>f?semLab(lunK(f)):'Sin fecha';m.iso=iso;m.ann=ANN;return m}
""" + fin
p = aqui / 'Codigo.gs'; c = p.read_text(encoding='utf-8')
c = re.sub(re.escape(ini) + r'.*?' + re.escape(fin), lambda _: bloque, c, flags=re.S) if ini in c else c.rstrip() + '\n\n' + bloque + '\n'
p.write_text(c, encoding='utf-8', newline='\n'); print('Codigo.gs', len(c))
