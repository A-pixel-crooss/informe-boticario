# Informe de servicios oBoticário

Un solo archivo: `index.html`. No se hacen copias.

| Cómo se abre | Qué versión muestra |
|---|---|
| Doble clic en `index.html` desde el computador | **Interna**: botones para cargar la base, descargar, etc. |
| Publicado en GitHub Pages (web) | **Cliente**: sin botones internos |
| En el computador, agregando `#cliente` al final de la dirección | Vista previa de la versión cliente |

## Conexión con la hoja de Google

La hoja **Seguimiento Boticario** es la fuente de datos del informe:

- **Hoja → informe:** al abrir o recargar el informe se ve lo último de la hoja (y cada 5 minutos si está abierto). No hay que volver a publicar.
- **Informe → hoja:** lo que se edita o carga en `index.html` abierto desde el computador se escribe en la hoja. Pide la clave de edición una sola vez por navegador: está en la hoja, menú *Informe Boticario → Ver clave de edición*.
- La página publicada solo lee.
- Si no hay conexión, los cambios quedan guardados en ese navegador y se reintentan (botón **Sincronizar con la hoja**). La página muestra entonces la copia incluida en `index.html`.

No cambies los nombres de las pestañas `Base` y `Seguimiento` ni los de sus columnas, y no edites `Base` a mano. El código de la conexión está en `hoja/Codigo.gs` (en la hoja: *Extensiones → Apps Script*). Si se modifica allí, hay que ir a *Implementar → Administrar las implementaciones → Editar → Nueva versión* para conservar la misma dirección.

## Actualizar para cada reunión

1. Descarga de la plataforma la base de **los días que faltan** (.csv o .xlsx).
2. Abre `index.html` con doble clic y pulsa **Cargar base del día**. Deja marcado **Conservar periodos anteriores**: solo se reemplazan las fechas que trae el archivo.
3. Espera el mensaje **Sincronizado con la hoja**. La página pública ya muestra el corte nuevo al recargarla.

El informe agrega a `Seguimiento` las guías del corte que necesitan gestión. El nombre y la dirección del cliente no se guardan.

## Anotaciones (se guardan por guía; una base nueva no las borra)

Agrega a la base que vas a cargar cualquiera de estas columnas. Solo se toman las celdas con valor:

| Columna | Qué hace |
|---|---|
| **Clasificación** | `No contar` · `Espera cliente` · `Devolución` · `Entrega confirmada` · `No recolectada (CEDI)` · `Investigación manual` · `Ninguna` (quita la clasificación) |
| **Anotación** | Texto de seguimiento. Se **suma** a la historia de la guía. |
| Motivo clasificación | Texto corto que acompaña la clasificación |
| Fecha manual | Entrega confirmada sin cierre en la base: fecha de entrega. Investigación manual: fecha de investigación. |
| Trazabilidad · tipo, Responsable, Fecha registro, No afecta indicador (Sí/No), Nota | Campos de la ficha de trazabilidad |

Efecto en los indicadores:
- **Espera cliente** y **Devolución**: no cuentan como servicio ni para el performance.
- **Devolución** con *Fecha manual*: ya devuelta al cliente en esa fecha. Sin *Fecha manual*: en proceso de devolución.
- **Entrega confirmada**: cuenta como entregada.
- **No recolectada (CEDI)**: no cuenta como tramitada.
- **No contar**: la operación excluye la guía del informe, con su motivo. También se logra poniendo `No` en «¿Cuenta en el informe?» de la pestaña **Detalle informe** (y `Sí` para volver a contarla).

**Descargar anotaciones** baja la lista completa de anotaciones (.csv) para revisarla.

## Editar la trazabilidad desde el informe (versión interna)

En la sección **Trazabilidad**, cada guía tiene el botón **Cambiar estado** (también está en las tablas de devoluciones). Para ir directo a una guía, usa **Cambiar el estado de una guía**. El formulario pregunta el estado, el motivo, la fecha (si aplica) y el responsable; el tipo, la historia, la fecha de registro y el «Estado del seguimiento» de la hoja se llenan solos.

Los motivos y responsables más usados están en lista; con «Otro» se escribe uno distinto. El **Comentario** agrega una línea a la historia con la fecha de hoy. Antes de guardar, el formulario muestra cómo queda la guía y si cuenta en los indicadores. Los motivos de cada lista se cambian en `MOTIVOS`, dentro de `index.html`.

Lo que guardes se envía a la hoja y se ve en la página publicada al recargarla.

## Hoja de seguimiento del equipo

El equipo edita las columnas amarillas de la pestaña **Seguimiento**. Las de encabezado azul salen en el informe; las de encabezado café son control interno. `Trazabilidad · detalle` es la historia completa de la guía.

### Qué cuenta en el informe y qué no

- **Cuadre por semana**: por cada corte, cuántas guías hay en la base, cuántas cuentan en el informe y por qué no cuentan las demás.
- **Detalle informe**: una fila por guía, con `¿Cuenta en el informe?`, el motivo, el resultado y el performance.

Se calculan solas al editar `Seguimiento` y al guardar o cargar desde el informe (o con *Informe Boticario → Actualizar detalle y cuadre*). Usan las mismas reglas de `index.html`: si cambian, ejecuta `python hoja/generar_codigo.py` y vuelve a pegar `hoja/Codigo.gs` en Apps Script.

## Filtro por mes y herramientas

- **Mes** y **Semana** (arriba a la derecha) filtran todo el informe. Las semanas van de lunes a domingo con la misma numeración de «Cumplimiento de la promesa por semana»; al elegir un mes solo aparecen sus semanas. *Imprimir / PDF* sale con el mes elegido. *Descargar HTML para publicar* siempre guarda todos los meses.
- **Ocultar / Mostrar herramientas** pliega la barra amarilla de botones.
- El encabezado y las pestañas quedan fijos al bajar por el informe.

## Publicar (solo si cambia el diseño o para renovar la copia de respaldo)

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
