// Datos › Fuentes: resumen de la bibliografía sobre la tasa de retiro (regla del 4 %). Solo texto, sin datos de la usuaria.

/** Tasa de éxito a 30 años con retiradas ajustadas a la inflación (Cooley, Hubbard y Walz, 1998, tabla 3, 1926-1995). */
const TRINITY_30 = [
  ['100 % acciones', 100, 95, 85, 68],
  ['75 % acciones / 25 % bonos', 100, 98, 83, 68],
  ['50 % acciones / 50 % bonos', 100, 95, 76, 51],
  ['25 % acciones / 75 % bonos', 100, 71, 27, 20],
  ['100 % bonos', 80, 20, 17, 12]
];

const li = (items) => `<ul class="src-list">${items.map((t) => `<li>${t}</li>`).join('')}</ul>`;

const table = `<table class="src-table"><thead><tr><th>Cartera</th><th>3 %</th><th>4 %</th><th>5 %</th><th>6 %</th></tr></thead><tbody>${TRINITY_30.map(([n, ...v]) => `<tr><td>${n}</td>${v.map((x) => `<td>${x} %</td>`).join('')}</tr>`).join('')}</tbody></table>`;

export const SOURCES_HTML = `
<section class="card stack-sm">
  <span class="card-title">La regla del 4 % en una frase</span>
  <p class="sheet-text">El primer año de jubilación retiras el 4 % de lo que tienes invertido; los años siguientes retiras esa misma cantidad subida con la inflación, sin mirar la bolsa. Con los datos históricos de EE. UU., una cartera con entre el 50 % y el 75 % en acciones aguantó así al menos 30 años incluso empezando en los peores momentos.</p>
  <p class="note">*lo que protege no es la rentabilidad media, sino tener margen frente a los años malos al principio de la jubilación</p>
</section>

<section class="card stack-sm">
  <span class="card-title">1. Bengen (1994): el origen del 4 %</span>
  <p class="note">William P. Bengen, «Determining Withdrawal Rates Using Historical Data», Journal of Financial Planning, octubre de 1994 (reimpreso en marzo de 2004)</p>
  ${li([
    '<strong>Idea:</strong> planificar con rentabilidades medias engaña. Lo que agota una cartera son los «eventos»: caídas fuertes de la bolsa, sobre todo si coinciden con inflación alta.',
    '<strong>Datos:</strong> rentabilidades anuales de EE. UU. desde 1926 (acciones de grandes empresas, bonos del Tesoro a medio plazo e inflación). De media: acciones 10,3 %, bonos 5,1 %, inflación 3 %.',
    '<strong>Método:</strong> el primer año se retira un porcentaje del valor inicial y después la misma cantidad ajustada por la inflación, con la cartera reequilibrada cada año. Mide cuántos años dura la cartera según el año en que empiezas (de 1926 a 1976). No incluye impuestos.',
    '<strong>Los peores momentos:</strong> 1973-74 (acciones −37 % con inflación del +22 %) fue el más dañino; luego 1937-41 (−33 %) y 1929-31 (−61 %, suavizado por la deflación). Una caída con inflación alta hace más daño que una con deflación.',
    '<strong>Resultados</strong> con 50 % acciones y 50 % bonos: al 3 % (y hasta el 3,5 %) la cartera duró siempre 50 años o más; al 4 % nunca se agotó antes de 33 años; al 4,25 % pudo agotarse en 28; al 5 %, quien empezó a finales de los 60 o principios de los 70 solo tuvo unos 20 años; al 6 %, con un horizonte de 30 años, la cartera habría aguantado en menos del 40 % de los casos.',
    '<strong>Cuánto en acciones:</strong> entre el 50 % y el 75 %. Menos del 50 % acorta la vida de la cartera y la hace crecer menos; más del 75 % la expone demasiado a una caída como la de 1929.',
    '<strong>Durante la jubilación:</strong> mantener la mezcla. Tras una caída, no pasarse a bonos: es mejor bajar un poco las retiradas (bajarlas un 5 % en 1930 dejaba un 20 % más de patrimonio en 1949). Tras años buenos, no subir las retiradas.'
  ])}
  <p class="sheet-text"><strong>Conclusión:</strong> como mucho un 4 % el primer año, sobre todo si te retiras a los 60 o antes. Un 5 % es arriesgado; un 6 % o más es «apostar». El horizonte a cubrir es la esperanza de vida más 5 o 10 años.</p>
</section>

<section class="card stack-sm">
  <span class="card-title">2. Estudio Trinity (1998)</span>
  <p class="note">Philip L. Cooley, Carl M. Hubbard y Daniel T. Walz (Trinity University), «Retirement Savings: Choosing a Withdrawal Rate That Is Sustainable», AAII Journal, febrero de 1998</p>
  ${li([
    '<strong>Pregunta:</strong> qué porcentaje del valor inicial se puede retirar cada año sin que la cartera llegue a cero en un plazo dado.',
    '<strong>Datos:</strong> EE. UU. de 1926 a 1995: el índice S&amp;P 500 para las acciones, bonos corporativos de alta calidad a largo plazo e inflación (IPC). Sin impuestos ni comisiones.',
    '<strong>Método:</strong> retiradas del 3 % al 12 %; plazos de 15, 20, 25 y 30 años; cinco mezclas de acciones y bonos. La <em>tasa de éxito</em> es el porcentaje de periodos históricos en que la cartera no se agotó.',
    '<strong>Sin ajustar por inflación</strong> los resultados son mucho mejores (por ejemplo, 50/50 a 30 años: éxito del 100 % hasta el 5 % y del 98 % al 6 %). Con la inflación, las tasas aceptables bajan mucho.',
    '<strong>Solo la posguerra (1946-1995):</strong> mejores resultados para carteras con al menos un 50 % en acciones.',
    '<strong>Capital que sobra:</strong> con un 4 % y 75 % en acciones, a 30 años la mitad de los casos terminó con más de 8,5 veces el capital inicial (sin descontar la inflación).'
  ])}
  <p class="note">*tasa de éxito a 30 años con retiradas que suben con la inflación (1926-1995)</p>
  <div class="row-scroll">${table}</div>
  <p class="sheet-text"><strong>Conclusiones:</strong> quien se retira joven debe retirar menos; la mayoría se beneficia de tener al menos un 50 % en acciones; con mayoría de acciones, un 3-4 % es muy prudente; un 8-9 % solo aguanta plazos de 15 años o menos; conviene planificar para vivir más que la esperanza de vida. Es una guía para planificar y ajustar sobre la marcha, no una garantía.</p>
</section>

<section class="card stack-sm">
  <span class="card-title">3. Bengen (2006): el libro</span>
  <p class="note">William P. Bengen, «Conserving Client Portfolios During Retirement», FPA Press, 2006</p>
  <p class="note">*pendiente de resumir: el archivo es demasiado grande para leerlo; se añadirá cuando se pueda leer el texto</p>
</section>

<section class="card stack-sm">
  <span class="card-title">Qué tener en cuenta</span>
  ${li([
    'Los estudios usan datos de EE. UU. y en dólares; en Europa y en euros la historia ha sido distinta.',
    'No cuentan comisiones ni impuestos: ambos reducen lo que se puede retirar.',
    'Están pensados para jubilaciones de unos 30 años; si te retiras antes, el porcentaje prudente es menor.',
    'En Meta, la app calcula su propia tasa (hasta los 90 años y con una rentabilidad igual todos los años), no la regla del 4 %: no tiene en cuenta los años malos que estudian estas fuentes y por eso puede salir más alta.'
  ])}
</section>`;

export function renderFuentes() {
  return {
    back: { href: '#/datos', label: 'Datos' },
    title: 'Fuentes',
    below: '*resumen de los estudios sobre la tasa de retiro segura (regla del 4 %)',
    html: SOURCES_HTML
  };
}
