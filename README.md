# Informe de servicios oBoticário

Un solo archivo: `index.html`. No se hacen copias.

| Cómo se abre | Qué versión muestra |
|---|---|
| Doble clic en `index.html` desde el computador | **Interna**: botones para cargar la base, descargar, etc. |
| Publicado en GitHub Pages (web) | **Cliente**: sin botones internos |
| En el computador, agregando `#cliente` al final de la dirección | Vista previa de la versión cliente |

## Actualizar para cada reunión

1. Descarga de la plataforma la base de **los días que faltan** (.csv o .xlsx).
2. *(Opcional)* Agrega columnas de anotación a esa base (ver abajo).
3. Abre `index.html` con doble clic y pulsa **Cargar base del día**, o arrastra el archivo a la zona punteada.
   - Deja marcado **Conservar periodos anteriores**: se reemplazan solo las fechas que trae el archivo y el resto (por ejemplo, octubre) se conserva.
   - Puedes cargar varios archivos seguidos.
4. Revisa el informe y pulsa **Descargar HTML para publicar**. Se descarga un `index.html` nuevo con toda la base y las anotaciones adentro.
5. Reemplaza el `index.html` de esta carpeta (y en GitHub) por el descargado.

> **No pegues la data a mano dentro del HTML.** Siempre usa *Cargar base* y luego *Descargar HTML para publicar*.

## Anotaciones (se guardan por guía; una base nueva no las borra)

Agrega a la base que vas a cargar cualquiera de estas columnas. Solo se toman las celdas con valor:

| Columna | Qué hace |
|---|---|
| **Clasificación** | `Espera cliente` · `Devolución` · `Entrega confirmada` · `No recolectada (CEDI)` · `Investigación manual` · `Ninguna` (quita la clasificación) |
| **Anotación** | Texto de seguimiento. Se **suma** a la historia de la guía. |
| Motivo clasificación | Texto corto que acompaña la clasificación |
| Fecha manual | Entrega confirmada sin cierre en la base: fecha de entrega. Investigación manual: fecha de investigación. |
| Trazabilidad · tipo, Responsable, Fecha registro, No afecta indicador (Sí/No), Nota | Campos de la ficha de trazabilidad |

Efecto en los indicadores:
- **Espera cliente** y **Devolución**: no cuentan como servicio ni para el performance.
- **Entrega confirmada**: cuenta como entregada.
- **No recolectada (CEDI)**: no cuenta como tramitada.

**Descargar anotaciones** baja la lista completa de anotaciones (.csv) para revisarla.

## Publicar

Página: https://a-pixel-crooss.github.io/informe-boticario/

Después de **Descargar HTML para publicar**, súbelo con una de estas dos opciones:

- **Desde la web:** en https://github.com/A-pixel-crooss/informe-boticario entra a *Add file → Upload files*, arrastra el `index.html` descargado y pulsa *Commit changes*.
- **Desde esta carpeta:** reemplaza `index.html` por el descargado y ejecuta:
  ```
  git add index.html
  git commit -m "Corte DD-mmm"
  git push
  ```

La página se actualiza en 1 o 2 minutos. GitHub guarda cada corte en el historial (*Commits*), así que no hace falta guardar copias.

Las bases (.csv / .xlsx) **no** se suben al repositorio: el archivo `.gitignore` las excluye.
