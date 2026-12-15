# Boletines IRVE · Comunidad de Madrid

Genera el expediente completo de un punto de recarga de vehículo eléctrico
rellenando un solo formulario: el CIE, la memoria técnica de diseño, el anexo de
la ITC-BT-52, el esquema unifilar, la solicitud de inscripción, la autorización
del titular y, si hace falta, el anexo de inspección del garaje.

**Todo ocurre en tu navegador.** Los datos del cliente no se suben a ningún
sitio: los PDF se generan en tu ordenador y se descargan de ahí. La página solo
sirve el programa, igual que serviría un folleto.

---

## Subirla a GitHub y publicarla

Doble clic en **`publicar.bat`**. Eso es todo.

La primera vez te pregunta tu nombre y tu correo, te abre GitHub para que crees
el repositorio y te pide su dirección. Las siguientes solo te pregunta qué has
cambiado y sube.

Antes de subir nada comprueba que no se cuela ningún dato personal: si encuentra
un DNI, un CIF, un CUPS, un correo o un móvil que no sea tuyo ni del expediente,
**se para y no sube**. El repositorio es público y lo que se sube una vez se
queda en el historial aunque luego lo borres.

### Lo único que hay que hacer a mano, y una sola vez

Cuando el script termine la primera subida te lo recuerda: en el repositorio,
**Settings › Pages**, en *Source* eliges **Deploy from a branch**, rama `main`,
carpeta **`/docs`**, y Save. En un par de minutos está en
`https://TU-USUARIO.github.io/TU-REPOSITORIO/`.

Hace falta tener [Git](https://git-scm.com/download/win) instalado. Si no lo
está, el script te lo dice y te da el enlace.

### Dos cuentas de GitHub

Windows guarda **una sola** contraseña de GitHub y Git la reutiliza para todos
los repositorios. Con dos cuentas, subir a un repositorio de la segunda falla con
un 403 aunque el repositorio sea tuyo: entra con la primera.

Se arregla metiendo el usuario en la dirección del repositorio, y así Windows
guarda una contraseña por cada cuenta:

```bash
git remote set-url origin https://TU-USUARIO@github.com/TU-USUARIO/TU-REPOSITORIO.git
```

`publicar.py` reconoce ese error, dice con qué cuenta estás entrando y de quién
es el repositorio, y se ofrece a cambiarlo él.

### Si prefieres hacerlo a mano

```bash
git add .
```

```bash
git commit -m "lo que hayas cambiado"
```

```bash
git push
```

Comprobando antes, siempre:

```bash
python herramientas/rastrear.py docs/plantillas/*.pdf
```

---

## Cómo se usa

La primera vez, en **Configuración**: los datos de tu empresa. Se guardan en ese
navegador y no hay que volver a escribirlos.

Después, por cada obra: cliente, plaza y planta, metros de línea y CUPS. Lo demás
viene puesto. Pulsas **Generar documentos** y te descargas el ZIP.

### El código postal

Un municipio puede tener muchos códigos postales: Madrid tiene más de
doscientos, y hasta la calle de Alcalá cambia de código a mitad. Por eso la
aplicación **los recuerda por calle**, no por localidad. La segunda instalación
del mismo pueblo, en otra calle, no hereda el código de la primera: la casilla
se queda vacía, que es lo correcto.

Si no lo sabes, el botón **Buscar** que hay junto a la casilla se lo pregunta a
[CartoCiudad](https://www.cartociudad.es/), el callejero oficial del Instituto
Geográfico Nacional, que lo da por calle y número. Si tu portal no está, coge el
más cercano de la calle y te avisa. Y si la calle cruza dos códigos postales, te
enseña los dos para que elijas el tuyo.

La búsqueda está acotada a la **provincia de Madrid**, que es para donde hace
boletines esto. Sin acotar, una calle con nombre común devuelve resultados de
media España. El día que haga falta otra comunidad se quita de `docs/cp.js`.

El resultado se contrasta **por calle y por municipio a la vez**, porque ninguna
de las dos cosas basta sola. La misma calle existe en medio país: buscando
«Calle Real» en Rivas-Vaciamadrid, el callejero contesta con la de Crémenes, en
León. Y dentro de un mismo municipio hay calles que se parecen: buscando «Mayor»
ofrece «Mayorga» y «Miguel Mayor», que son otras calles con otro código. Si la
calle existe pero en otro sitio, te lo dice en vez de darte un código de allí.

**Es lo único de toda la aplicación que sale de tu ordenador**, y por eso hay que
pulsar el botón: no se consulta nada solo. Lo que sale es la dirección —tipo de
vía, nombre, número, localidad y provincia—, nunca el nombre, el DNI, el teléfono
ni el correo de nadie. Si no hay red, o el servicio no contesta, se escribe a
mano y no pasa nada más.

### Copia de seguridad

Lo tuyo vive en el navegador. Si cambias de ordenador, borras los datos de
navegación o usas otro navegador, lo pierdes. En **Configuración** tienes
**Descargar copia**, que te guarda en un archivo los datos de empresa, los
valores por defecto, los códigos postales y el historial. Con **Restaurar copia**
lo devuelves.

---

## Qué hay en cada carpeta

| Carpeta | Qué es |
|---|---|
| `docs/` | La aplicación que se publica. Es la que se usa. |
| `docs/plantillas/` | Los impresos oficiales y el mapa del CIE. **Copia única**: la versión de escritorio lee de aquí también, para que no haya dos que se desincronicen. |
| `fuente/` | Los impresos tal como llegaron y el `CIE.xls` original. **No se sube nada de aquí**: llevan dentro los datos de otros trabajos y tu NIF. Se queda en tu ordenador por si hay que rehacer una plantilla. |
| `nucleo.py` | El mismo motor escrito en Python. Se conserva porque es el que valida al del navegador: `herramientas/comparar.py` genera el expediente por los dos caminos y compara campo por campo. |
| `servidor.py`, `web/` | La versión de escritorio. **Su pantalla se quedó atrás** (le faltan campos que sí están en `docs/`). El motor sí está al día. Usa la del navegador. |
| `config.json`, `prueba.json` | Tus datos y un expediente de prueba. **No se suben al repositorio.** Junto a ellos están `config.ejemplo.json` y `prueba.ejemplo.json`, que sí, con los datos en blanco. A `config.json` se le completa lo que le falte con `config.ejemplo.json`, así que una configuración de antes recibe igual lo que se haya añadido después. |
| `publicar.bat` | Sube la aplicación a GitHub. Doble clic. Antes de subir pone el sello de versión y comprueba que no se cuela ningún dato personal. |
| `docs/plantillas/campos.json`, `docs/plantillas/img/` | Los huecos de cada impreso (dónde están, qué tamaño tienen, qué pone al lado y si los rellena la aplicación) y la imagen de cada página, para poder pincharlos sobre la hoja desde Configuración. |
| `herramientas/` | Preparación de los impresos y comprobaciones. Solo se usa si cambia un impreso oficial. |
| `empaquetar/` | Instalador y firma de código, por si algún día se vende. |
| `CONSEJO-multicomunidad.md` | Cómo llevar esto a las otras comunidades. |

---

## Detalles técnicos

Sin dependencias que instalar ni paso de compilación. La página carga
[pdf-lib](https://pdf-lib.js.org/) y [JSZip](https://stuk.github.io/jszip/) desde
un CDN y el resto son cuatro módulos de JavaScript:

- `motor.js` — cálculos eléctricos, comprobaciones y el mapa de campos de cada impreso.
- `relleno.js` — rellena los impresos con formulario.
- `cie.js` — dibuja el CIE sobre el impreso en blanco, con las tres fórmulas del
  libro oficial reescritas: el identificador del certificado, el aviso
  FALTAN DATOS / COMPLETADO y la comprobación del CUPS.
- `cp.js` — el código postal: la memoria por calle y la consulta al
  callejero oficial.
- `app.js` — la pantalla.

El motor de JavaScript se comprobó contra el de Python sobre el mismo
expediente: **cero diferencias** en los 1.852 campos de los cuatro impresos con
formulario, y las mismas 751 palabras en el CIE. La comprobación se repite con:

```bash
python herramientas/comparar.py
```

### Lo que pone en cada documento se elige sobre el propio documento

En **Configuración**, una pestaña por impreso, y dentro **la hoja tal como va a
salir**. Cada hueco enseña lo que va a decir y de dónde sale:

| Color | Quién lo pone |
|---|---|
| Azul | El expediente de cada cliente |
| Ámbar | Lo que tienes puesto por defecto |
| Verde | Lo que has cambiado tú |
| Punteado | Vacío: pincha y escribe |

Se pincha cualquiera y se cambia ahí mismo, con un solo botón: **Guardar como
predeterminado**. Hay buscador -que encuentra por lo que pone al lado, por el
nombre del campo, por el nombre del ajuste o por lo que va a salir escrito- y
zoom al 150 y 200 % para los impresos de letra pequeña.

Antes esto estaba **en tres sitios**: una rejilla de valores con nombre, una
lista de campos sueltos y la hoja. Ninguno de los tres enseñaba el resultado, y
los tres se pisaban entre sí.

#### El CIE también, aunque no sea un formulario

Los otros seis impresos son PDF con huecos: cada hueco trae su nombre, su sitio
y su tamaño. El CIE no: es una hoja de cálculo que se dibuja encima del impreso
en blanco, y `cie_mapa.json` solo guarda **un punto y una alineación** por celda,
que es lo que necesita el motor para escribir.

Para poder pincharla hace falta un recuadro, y se reconstruye la rejilla de la
hoja de cálculo: el nombre de la celda dice su columna, y de las celdas
alineadas a la izquierda sale dónde empieza cada columna. Lo ancho de cada una
llega hasta la siguiente celda que tenga algo escrito, que es donde de verdad se
acaba el sitio; así una celda combinada como «INFRAESTRUCTURA DE RECARGA
VEHÍCULO ELÉCTRICO» se ve entera y una vacía se queda del ancho de su columna.

Dos celdas del CIE no salen de la configuración sino de una fórmula: el número
del certificado y el resultado de comprobar el CUPS. Se enseñan igual, marcadas
como «lo pone el expediente», para que al pincharlas avise: escribir ahí un
número de certificado fijo dejaría **todos** los expedientes con el mismo.

El recuadro del sello de la EICI sigue vacío, en la pantalla y en el documento.

#### Filas donde solo puede ir marcada una

«Puesta a tierra: Picas / Placas / Mallas» es una fila de esas. Emplazamiento
-Planta Baja, Entresuelo, 1º Sótano, Cada 6 Plantas, En Cada Planta- es otra, y
Ubicación otra más.

En el impreso son huecos de texto sueltos donde se escribe una X, así que nada
impedía que salieran dos marcadas: la X de Picas estaba escrita a pelo en el
mapa, y si además añadías una X en Mallas, **el documento salía con las dos** y
no había forma de verlo hasta abrir el PDF.

Ahora la fila es una sola cosa. Al elegir una opción, el motor escribe la marca
en la suya y **vacía las demás del grupo**, siempre: tanto si la eliges en la
pantalla como si escribes una X a mano en otra casilla de la fila. Los grupos se
declaran en la configuración (`opciones_excluyentes`), no en el código, así que
se puede añadir uno nuevo sin tocar el programa.

Los nombres de las opciones están mirados uno a uno contra el impreso: en el MTD
los rótulos son dibujo, no texto, y no se pueden sacar solos.

#### Cómo sabe la pantalla a qué hueco va cada ajuste

No lleva una lista a mano -se quedaría vieja en cuanto alguien tocara el mapa
del impreso-. Le pregunta al motor: pone una marca imposible en cada valor, arma
el documento y mira en qué hueco ha salido. Con las casillas no vale una marca,
así que las apaga y mira cuál cambia.

Por eso «Presupuesto, materiales» se cambia en un sitio y sale en los dos huecos
que lo llevan, sin que nadie tenga que acordarse de que son dos.

Los huecos y las imágenes salen de `herramientas/indice_campos.py`, que recorre
cada impreso, dibuja cada página a imagen y apunta de cada campo dónde está y
qué tamaño tiene, su página, el texto que tiene al lado y si lo rellena la
aplicación. Hay que volver a ejecutarlo si Industria cambia un impreso.

### Lo que cambia con el esquema: `por_esquema`

Hay esquemas que no son solo un número en el CIE. El 4a es el de vivienda
unifamiliar, y una casa no tiene plaza numerada ni planta de garaje, tiene el
contador en un CPM y el garaje es suyo.

Qué cambia cada esquema se **declara** en la configuración, en `por_esquema`,
hermana de `por_seccion`:

| Clave | Qué hace |
|---|---|
| `vaciar` | campos del formulario que se dejan en blanco |
| `poner` | valores que se proponen; se pueden cambiar a mano |
| `mtd` | qué se marca en un grupo de opciones excluyentes del MTD, solo en ese expediente |
| `nota` | lo que se enseña bajo el desplegable, para que nada cambie callando |

Añadir otro esquema con sus ajustes no exige tocar el programa.

**En el formulario** (`cambiarDeEsquema`), primero se deshace la regla del
esquema anterior —cada campo vuelve a su valor habitual: el predeterminado
técnico si lo tiene, o el inicial del formulario— y luego se aplica la del
nuevo. Sin eso, elegir el 4a por error dejaría un garaje comunitario sin planta
y con el contador en un CPM. Cuando el esquema llega ya puesto —un borrador, un
expediente que se reabre— no se aplica nada: los datos mandan.

**En los motores** (`conLoDelExpediente` / `con_lo_del_expediente`), un dato
`mtd_<grupo>` del expediente sustituye, solo para él, la opción fijada en
Configuración. Hoy se usa `mtd_ubicacion`. Si el expediente no lo trae —un
borrador o un expediente de antes—, los motores aplican la
regla de su esquema (`por_esquema.<esquema>.mtd`): un 4a no puede salir con
centralización de contadores, venga de donde venga. En la regla, un grupo con
`""` quiere decir «ninguna marcada»: el 4a lleva `"emplazamiento": ""`, porque
una vivienda unifamiliar no tiene planta de contadores, y la fila
*Emplazamiento* sale sin ninguna X. La nota del esquema lo dice en pantalla
(principio VI: nada cambia sin avisar).

En esas filas la regla manda también sobre los **extras**: una X puesta a mano
sobre la hoja del MTD, en Configuración («Centralización Panel», «1º Sótano»),
iba encima de todo y un 4a salía con ella, también al recuperar un expediente
del historial, que trae guardados los extras de cuando se hizo. Ahora
`conLoDelExpediente` aparta de los extras los huecos de las filas que decide el
expediente. En los demás esquemas esas X siguen saliendo.

Tres trampas que salieron al hacerlo:

- **La planta volvía sola.** Un valor técnico que llega vacío recupera su
  predeterminado, y la planta de un 4a reabierto era «-1» otra vez. Lo que el
  esquema del expediente vacía se queda vacío.
- **La planta vacía se colaba en los predeterminados.** *Guardar estos valores
  como predeterminados* estando en 4a no guarda lo que el esquema vacía.
- **`form.reset()` no vacía un campo oculto.** Para el navegador, el valor de
  un `<input type="hidden">` *es* su valor inicial. Al vaciar el formulario
  después de un 4a, el siguiente expediente —del esquema que fuera— seguía
  marcando «CPM-Armario Fachada» en el MTD sin que se viera en ningún sitio.
  Se borra a mano (`olvidarLoDelMtd`).

### Los municipios viajan dentro de la aplicación

`docs/datos/municipios-madrid.json` lleva los 179 municipios de la provincia
con sus códigos postales (6,9 KB). Lo hace
`herramientas/hacer_municipios.py`, que se ejecuta **una vez, aquí**, no en la
aplicación: baja el callejero del censo electoral del INE —publicado en
`inigoflores/ds-codigos-postales-ine-es`—, se queda con los de la provincia 28
y escribe el JSON. Si algún día cambia algo, se vuelve a ejecutar.

Así el desplegable sale lleno sin haber escrito nada antes y sin preguntar a
nadie, que es lo que pide el principio II: **el callejero del IGN se queda como
estaba, solo con botón**. De hecho ahora se pulsa menos, así que sale menos
información del ordenador que antes.

El fichero guarda el nombre **con sus tildes y en orden natural** —«EL ÁLAMO»,
no «Álamo, El»—, que es como va a los impresos, y se busca por su forma
normalizada, que es como se teclea con prisa. Los municipios que ya tuvieras en
la libreta y estén en la lista no salen dos veces.

El código postal automático solo se pone cuando el municipio tiene **uno solo**
(140 de 179). Con varios no se inventa ninguno: rellenar por municipio era
justo lo que fallaba antes y por eso se quitó.

### La empresa predeterminada y la del expediente

`empresa_activa` hacía dos papeles a la vez: la que firma este expediente y la
que sale al empezar. Elegir una en el desplegable cambiaba también la de por
defecto. Ahora son dos:

| | Qué es | Dónde se cambia |
|---|---|---|
| `empresa_predeterminada` | la que firma al abrir y al vaciar | Configuración, botón *Usar esta por defecto* |
| `empresa_activa` | la de **este** expediente | el desplegable del formulario |

Quien tenga ajustes de antes no trae predeterminada: se toma la activa que
hubiera —que es la que estaba usando— y **se guarda en el acto**. Si no se
guardara, al recargar se volvería a sacar de la activa, que para entonces sería
la del último expediente, y la predeterminada iría cambiando sola.

Dos trampas que salieron al hacerlo:

- **El desplegable volvía a la primera empresa al vaciar.** `form.reset()` no
  deja el desplegable como estaba: lo devuelve a su estado **inicial**, y las
  opciones se creaban sin marcar ninguna como inicial. Se arregla con el tercer
  argumento de `new Option(texto, valor, inicial, elegida)`.
- **Lo tecleado en Configuración podía acabar en la otra empresa.**
  `recogerEmpresa` guardaba en `empresaElegida()`, o sea en `empresa_activa`.
  Al vaciar el formulario, la activa vuelve a la predeterminada mientras la
  pantalla sigue enseñando otra pestaña: en ese hueco, lo de una empresa se
  copiaba encima de la otra. Ahora se guarda en `EMPRESA_EN_PANTALLA`, la que
  pintó `pintarConfigEmpresa`, que es la que el usuario está viendo.

### La marca y el modelo del cargador es un valor técnico más

`descripcion_punto` era una leyenda gris: si no se escribía nada, los
documentos salían con `PUNTO DE RECARGA V.E. TIPO 2`, sin marca ni modelo.
Ahora es un valor de `tecnica`, como la sección o el calibre del diferencial:
viene escrito en el formulario, se cambia por expediente y se guarda con el
botón de predeterminados.

Los dos motores lo leen de los valores técnicos (`tec.descripcion_punto` /
`preset["descripcion_punto"]`), no de los datos del formulario, que es lo que
hace que el valor de fábrica llegue a los documentos cuando el usuario no
escribe nada.

**Ojo con los huecos vacíos**: un borrador o un expediente guardado antes de
este cambio trae la clave escrita y vacía. `cargarDatos` ya no pisa un valor
técnico con el vacío: vuelve al predeterminado —y en un expediente antiguo el
predeterminado es el que se guardó con él, así que sigue saliendo lo de aquel
día—.

La potencia de la cabecera de la memoria pasa a escribirse con coma —7,36 kW—,
que es como se lee en español. Antes casi nunca se veía, porque el usuario
escribía la potencia dentro del texto del cargador.

### Cuando el titular es una empresa

Una empresa no tiene apellidos y no firma sola. El impreso de la autorización
lo dice con todas las letras —«o representante del titular en caso de persona
jurídica»— y la solicitud reserva su apartado 2 para él, «obligatorio si el
titular no es persona física».

Quién es empresa lo decide `esEmpresa()` / `es_empresa()`, y lo decide el NIF,
que es lo fiable: un CIF es letra + 7 dígitos + control, y las letras de
persona jurídica son `ABCDEFGHJNPQRSUVW`. Las **K, L y M se quedan fuera a
propósito**: son de persona física —menores, residentes fuera y extranjeros sin
NIE—. Un DNI o un NIE zanjan la cuestión en sentido contrario, aunque el nombre
parezca de empresa.

Mientras el NIF no esté escrito, decide el nombre: la forma de sociedad al
final (*S.L.*, *S.A.U.*, *C.B.*, *S.COOP*…) o el tipo de entidad en cualquier
parte (*comunidad de propietarios*, *ayuntamiento*, *fundación*…).

Entonces la pantalla deja de exigir los apellidos del titular y abre el bloque
del representante. Y `quienFirma()` / `quien_firma()` devuelve quién firma los
dos documentos que firma el cliente:

| | Nombre | NIF |
|---|---|---|
| persona | el titular | el suyo |
| empresa | el representante | el del representante |

Solo el nombre de quien firma: el impreso ya dice de suyo «como
titular/representante de la instalación». En el CIE el representante tiene su
propia línea (`F12` y `T12`, debajo de la dirección del titular) y no cuenta
para el COMPLETADO: en el XLS oficial esa fila no tiene control, porque es un
«si procede».

### El esquema unifilar

Se rellena solo, con la línea que has configurado: número de conductores,
sección, material y aislamiento en la derivación individual, y el calibre del
magnetotérmico y del diferencial con su sensibilidad y su clase. Abajo van el
titular, el emplazamiento, la empresa instaladora y la fecha.

#### Lo que lleve el cuadro además del general y el diferencial

En **Conductor y protecciones** hay una fila: *Protección añadida en el cuadro*,
con su calibre. Son **opciones, no se suman**:

| | Dónde va | Calibre de siempre |
|---|---|---|
| Ninguna | — | — |
| DPN | **En la línea** del punto de recarga | 32 A |
| Magnetotérmico | **En la línea** del punto de recarga | 32 A |
| DPN con base schuko | **En derivación** | 16 A |

Con el DPN con base schuko, del diferencial parten dos líneas: una al punto de
recarga y otra a esa base. Por eso ahí **no va el DPN de la línea**: el punto de
recarga cuelga del diferencial.

Que vaya en la línea o en derivación no se elige: lo dice el tipo, en
`tipos_proteccion_extra` de la configuración. En serie estaría mal para la base
schuko —el cargador quedaría colgando de un calibre que no es el suyo— y en
derivación estaría mal para el DPN de la línea.

#### Protección de cabecera: cuando el cargador va en un subcuadro

En el esquema 4, si en el cuadro general de la vivienda no hay hueco, las
protecciones del cargador se montan en un subcuadro y en el cuadro general
queda un magnetotérmico y un diferencial que protegen la línea hasta él. Se
declara en **Conductor y protecciones**, fila *Protección de cabecera
(subcuadro)*, que solo aparece con los esquemas **4a y 4b** y empieza siempre
en «Ninguna»: es de cada expediente, no un valor predeterminado.

| | De siempre | Se puede cambiar |
|---|---|---|
| Magnetotérmico | 2×32 A | calibre |
| Diferencial | 2×32 A, 300 mA, tipo A, no selectivo | calibre, sensibilidad, tipo (AC, A, F, B) y si es selectivo |

Las protecciones del punto de recarga no cambian (general y diferencial de
40 A). Lo que sale:

- **Unifilar**: la cabecera dibujada al principio de la línea, y un recuadro
  azul de trazos por cuadro, con su nombre: «CUADRO GENERAL DE MANDO Y
  PROTECCIÓN DE LA VIVIENDA» y «SUBCUADRO DEL PUNTO DE RECARGA». Sin cabecera
  no hay recuadros.
- **MTD, tabla de dispositivos (página 3)**: fila 1 la cabecera, fila 2 el
  punto de recarga, fila 3 la protección añadida si la hay. La tabla tiene
  cuatro filas; las dos últimas traen los nombres de campo salteados
  (`FILAS_DISPOSITIVOS`).
- **Memoria del MTD y «Información adicional» del CIE**: declarada.
- **Potencia máxima admisible** (MTD, anexo y CIE): se calcula con el
  magnetotérmico **más pequeño** de los dos. Con 32 A delante de 40 A son
  7,36 kW, no 9,2.
- **Protecciones generales**: el «Int. General Instalación» del CIE y las
  casillas sueltas del MTD (módulo de medida y fila del punto de recarga en
  «Otras instalaciones») llevan las del cuadro de la vivienda —ese mismo
  magnetotérmico y su diferencial—, para que casen con la potencia: 7,36 kW con
  un interruptor de 40 A da error en el CIE. Los 40 A del subcuadro siguen en
  su fila de la tabla, en la memoria y en el unifilar (`proteccionesGenerales`).

Todo lo de siempre está en `proteccion_cabecera` de la configuración. Los
campos del formulario son `cab_tipo` (`""` o `"si"`), `cab_mag_a`, `cab_dif_a`,
`cab_dif_ma`, `cab_dif_clase` y `cab_dif_selectivo` (`"si"`/`"no"`). Con un
esquema que no la admite no sale aunque el dato venga escrito.

En los demás esquemas (1, 2 y 3) la línea no sale de un cuadro sino de los
contadores del edificio, y el unifilar lo dice: bajo el arranque de la línea
pone «CENTRALIZACIÓN DE CONTADORES». Qué esquemas lo llevan y con qué texto está
en `rotulo_origen` de la configuración; en los 4 no se pone.

Sale **dibujado en el esquema unifilar**, escrito en la memoria descriptiva del
MTD y en la información adicional del CIE, y declarado en la tabla *Datos
técnicos dispositivos generales mando y protección* de la página 3 del MTD: la
primera fila sigue siendo el general y el diferencial, y la segunda es la suya:

| | Fases / Sección | Intensidad nominal | Poder de corte |
|---|---|---|---|
| fila 1 | 2 × 10 mm² | 2 × 40 A | 6 kA |
| fila 2 | 2 × 10 mm² | **2 × 32 A** | 6 kA |

La sección es la misma de arriba —protege ese cable, no otro— y el poder de
corte va puesto a **6 kA**, que es lo que trae un DPN o un magnetotérmico de
carril; el impreso lo pide y no hay dónde elegirlo. Las casillas del ICP y del
diferencial se quedan en blanco: de eso ya responde la primera fila. Se guarda con el botón de siempre,
**Guardar estos valores como predeterminados**, así que el caso habitual sale
puesto desde el principio.

El símbolo del interruptor no se redibuja: se calca el que ya trae el esquema y
se estampa donde toca, así que el trazo es el mismo. La base de enchufe sí se
dibuja —media circunferencia, su diámetro y la barra de tierra, que es lo que
distingue una schuko de una base sin tierra.

#### Sitio para las protecciones que se añadan

Un cuadro de verdad lleva a menudo algo más: el DPN de la línea del cargador y,
a veces, otro DPN con su base schuko. En el esquema original entre el
diferencial y el recuadro del punto de recarga quedaban **36 puntos**, lo justo
para un aparato y pegado.

Encima de la línea de la derivación individual había 150 puntos sin usar, así
que `herramientas/hacer_unifilar.py` **sube ese bloque 60 puntos** —la línea, el
general y el diferencial, con sus rótulos— y alarga la vertical. Debajo del
diferencial quedan **96 puntos**: caben dos aparatos más con su separación.

No redibuja nada: calca el bloque del propio esquema y lo estampa más arriba,
así que el trazo es exactamente el mismo. Después hay que pasar
`limpiar_plantillas.py`, porque el original lleva dentro datos de otro trabajo.

### Los dos botones del MTD

El MTD trae dos botones, **Limpiar Campos** e **Imprimir**. Mirando el archivo
original por dentro:

- **Limpiar Campos** es un borrado de formulario, y respeta cuatro campos:
  año, código de impreso, día y mes.
- **Imprimir** no es una macro ni hace nada especial. Su acción es
  `/S /Named /N /Print`, que es **literalmente el comando Imprimir del visor**,
  lo mismo que pulsar Ctrl+P.

Lo que sí importa es otra cosa: el impreso marca **trece campos como «no
imprimir»**, que son los dos botones de cada una de las seis páginas y el aviso
amarillo de la cabecera. Por eso al imprimir no salen. Y el MTD que aprobó la
OCA, mirado por dentro, tampoco los lleva **y conserva sus campos de formulario**,
es decir, no está aplanado.

Así que el MTD sale **sin los botones ni el aviso y aplanado**: exactamente lo
que saldría al pulsar Imprimir y elegir «imprimir a PDF». Los datos quedan
fijos y ya no hay formulario. No hace falta pulsar nada.

Al aplanar apareció un detalle del impreso: **el dibujo de un campo vacío no es
transparente, es un rectángulo blanco**. Mientras es un formulario da igual,
porque el visor lo redibuja; pero al aplanarlo queda estampado y se come las
líneas de las tablas, que salen a trozos. Como un campo sin texto no aporta
nada al documento impreso, se quita entero antes de aplanar.

Y otro: tres campos de la cabecera oficial («Dirección General de», «Etiqueta
de Registro», «Comunidad de Madrid») traen el dibujo sin declarar `/Type
/XObject /Subtype /Form`. Como campos se ven igual, pero al aplanar
desaparecían. Se completa en `herramientas/limpiar_plantillas.py`.

### La solicitud, sobre el impreso oficial

El impreso que publica la Comunidad de Madrid es **plano**: no trae ni un campo
donde escribir. El que se usaba antes se los había puesto alguien por su cuenta
y se quedó caducado. Cambia más que una casilla:

| | El caducado | El de abril de 2024 |
|---|---|---|
| Dirección General | Descarbonización y Transición Energética | **Transición Energética y Economía Circular** |
| Consejería | Medio Ambiente, Vivienda y Agricultura | **Medio Ambiente, Agricultura e Interior** |
| Apartado 3 | «…en baja tensión» | «…**autorizada para la tramitación del expediente**» |
| Apartado 8 | — | opción nueva: **Industrial. CNAE** |
| Unidad | SGIE | **EXIN** |
| Apartado 6 | vía, nº, CP, bloque, escalera, piso, puerta, localidad | **vía, nº · CP, localidad** |

`herramientas/hacer_solicitud.py` coge el oficial y le pone los campos encima.
Las casillas **salen de la propia tabla del impreso**: en cada fila, lo que hay
detrás de un rótulo y hasta el siguiente rótulo es el hueco de ese dato. Así no
hay coordenadas escritas a mano que se queden viejas en cuanto Industria mueva
una línea. Los cuadraditos de marcar se buscan por su carácter (una Wingdings
metida como texto) y se numeran por dónde caen —`marca_expediente_1`,
`marca_tipo_10`, `marca_doc_1`—, **no por su rótulo**: un rótulo se reescribe de
un año para otro y entonces el motor dejaría de encontrar su casilla.

Los huecos van con la letra en automático. Con un tamaño fijo, un nombre largo
—«SAN SEBASTIAN DE LOS REYES»— se corta en el borde del hueco.

En el apartado 6 ya no hay bloque, escalera, piso ni puerta: eso va dentro del
nombre de la vía entre paréntesis, que es como lo rellenan en Industria.

```bash
npm run solicitud
```

### De dónde salen los impresos

El MTD es el oficial, descargado tal cual de la sede de la Comunidad de Madrid:

- [Tramitación de instalaciones eléctricas](https://sede.comunidad.madrid/autorizaciones-licencias-permisos-carnes/tramitacion-instalaciones-electricas/presencial)
- [Modelo de Memoria Técnica de Diseño](https://gestiona7.madrid.org/i012_impresos/run/j/VerImpreso.icm?CDIMPRESO=IMPRE2722)
- [Modelo de certificado de instalación (el XLS del CIE)](https://gestiona7.madrid.org/i012_impresos/run/j/VerImpreso.icm?CDIMPRESO=1134FO1)
- [Solicitud de inscripción BT-1134F1](https://sede.comunidad.madrid/sites/default/files/ADEL/ckeditor/solicitud_bt_generica_dgteyec_15042024.pdf)
  — guardada en `fuente/SOLICITUD-oficial-15042024.pdf`

Si Industria cambia un impreso, se descarga de ahí, se pasa por
`herramientas/limpiar_plantillas.py` y se comprueba con
`herramientas/comparar.py` que los campos siguen llamándose igual.

### Los impresos no venían en blanco

Los PDF de partida no eran impresos vacíos: eran expedientes ya rellenados de
otros trabajos, con los campos borrados por encima. Por dentro seguían llevando,
invisible al abrirlos pero recuperable con cualquier extractor de formularios:

- el nombre, el DNI, la dirección, el teléfono y el correo de **clientes de
  otras instalaciones**, y los datos de **otra empresa instaladora**;
- campos de formulario que no colgaban de ninguna página, de un impreso
  anterior distinto;
- el dibujo del texto viejo, que sobrevive aunque se cambie el valor del campo.

Todo eso salía dentro de cada documento generado. **El MTD ya no es ese: se ha
sustituido por el oficial de Industria**, que está virgen de verdad (solo trae
sus siete campos de cabecera y aviso legal). Los demás se limpian una sola vez,
sobre las plantillas:

```bash
python herramientas/limpiar_plantillas.py
```

Y se comprueba, tanto en las plantillas como en lo que se entrega:

```bash
python herramientas/rastrear.py docs/plantillas/*.pdf salida/*/*.pdf
```

Tres cosas que se aprendieron limpiándolos, por si hay que repetirlo con otro
impreso:

- **No se puede borrar la clave `/AP` de un campo.** Queda escrito un `null`
  literal y a partir de ahí el visor ya no sabe redibujarlo: el impreso acepta
  valores pero sale en blanco. Lo que sí funciona es dejar el dibujo vacío.
- **El valor no siempre está en el recuadro.** En los impresos con nombres del
  tipo `topmostSubform[0].Page1[0].Campo[0]` vive en un campo padre. Pero si se
  le pone valor al recuadro suelto, que es solo el dibujo, el impreso deja de
  funcionar. El valor solo va donde hay nombre de campo.
- **El AcroForm no se puede rehacer de cero.** Ahí vive `/DR`, el catálogo de
  fuentes. Sin él los campos se quedan mudos. Y en algunos impresos está escrito
  dentro del catálogo en vez de apuntar a un objeto aparte.

### La comunidad es del municipio de la instalación

El garaje está donde está la instalación, así que la comunidad de propietarios
que lo tiene es de ese mismo municipio. En el anexo del garaje, la localidad,
el código postal y la provincia de la comunidad salen de `empl_*` cuando no se
ha escrito nada en `cp_*`, en los dos motores, y por eso han dejado de llevar
leyenda gris: ya van puestos.

En la pantalla se copian además a la vista, para poder cambiarlos. Cada uno
deja de copiarse en cuanto se escribe a mano —`dataset.tocado`—, así que se
puede corregir uno sin que los otros dos se queden atrás. Al abrir un
expediente guardado, lo que venga escrito manda.

### Las leyendas grises no tiñen lo que escribe el cliente

En el anexo del garaje hay huecos que rellena el cliente, y salen con una
leyenda en gris diciendo qué va en cada uno. El problema: al escribir encima,
lo suyo salía también en gris, como si fuera otra leyenda.

Se arregla separando las dos cosas. El **dibujo** del campo se genera en gris
—que es lo que se ve— y justo después se le devuelve el negro al campo. El
visor usa el dibujo para enseñarlo y el `/DA` para lo que se teclea dentro, así
que valen los dos a la vez: la leyenda se ve gris y lo que escribe el cliente
sale negro, como el resto del documento. Sin JavaScript dentro del PDF, que no
todos los visores lo ejecutan.

### El texto del CIE no puede salirse de su casilla

Un valor largo se salía del recuadro y se montaba encima del rótulo de al lado:
«URBANIZACION» pisaba el «Nombre vía:» que tiene detrás. Un CIE con el texto
fuera de su casilla no vale.

El mapa decía **dónde empieza** cada dato, pero no hasta dónde puede llegar. Eso
lo apunta ahora `herramientas/anchos_cie.py`, y lo saca del propio impreso en
blanco: en la línea de cada celda, lo siguiente que hay impreso a la derecha es
donde se acaba el sitio. Si en esa línea no hay nada, no hay límite —es lo que
hace la hoja de cálculo cuando las celdas de al lado están vacías, y por eso la
empresa distribuidora y la información adicional ocupan media hoja.

Cuando el texto no cabe, **se encoge; no se parte**. Partirlo rompería un NIF o
un CUPS por la mitad, añadiría renglones que se montan con la fila de abajo, y
—como cada motor mide las letras un poco distinto— dejaría de salir lo mismo en
el navegador y en Python.

### El COMPLETADO del CIE, y el recuadro que sí va vacío

Arriba a la derecha del CIE hay un recuadro redondeado con dos cosas dentro que
son distintas y que es fácil confundir:

| | |
|---|---|
| **«Sello y fecha EICI»** y el hueco grande | Va **vacío**. Ahí sellan y firman ellos |
| **«COMPLETADO»**, abajo a la derecha | Lo escribe la hoja de cálculo. **Tiene que salir** |

Confundirlas costó un certificado rechazado: se dejó de escribir el COMPLETADO
entero, y sin él la EICI no lo admite. Ahora vuelve a salir, en el sitio exacto
donde lo pone la hoja: la posición está medida sobre un CIE de los que ya han
aceptado, porque la sonda que sitúa las celdas no puede entrar en una celda de
fórmula y la había dejado diez puntos más arriba y cincuenta a la izquierda.

Si los datos no dan para completarlo, ahí pone **CIE INCOMPLETO** —igual que la
hoja de cálculo— y la aplicación avisa antes de entregar.

Para que no vuelva a pasar en silencio, `npm run formato` genera un certificado
y comprueba que lleva todo lo que lleva el impreso en blanco, más ese aviso y el
identificador.

### Cuatro recuadros que salían en blanco

En el anexo del garaje, el NIF del cliente, su domicilio, el domicilio de la
comunidad y el lugar de la firma salían vacíos en algunos visores aunque el
texto estuviera dentro del PDF. El motivo: esos cuatro recuadros vienen con el
**rectángulo del revés** —la esquina de abajo por encima de la de arriba—. La
norma lo permite, pero hay visores que directamente no dibujan ese campo.

Costó dar con ello porque las herramientas de aquí sí los enseñaban: MuPDF los
pone del derecho al leerlos. Se enderezan en
`herramientas/limpiar_plantillas.py`, y de paso el ajuste de la letra toma el
alto en valor absoluto, que con un alto negativo elegía el tamaño mínimo.

### Varias empresas instaladoras

Se puede tener más de una y elegir cuál firma cada expediente. Lo que cambia de
una a otra es el bloque entero -razón social, NIF, registro industrial, el
instalador y su número de certificado-, así que cada una se guarda completa, con
un identificador propio que no cambia aunque le cambies el nombre.

Lo que **no** cambia es el resto del programa: `CFG.empresa` sigue siendo la
empresa elegida en cada momento, y los mapas de los impresos y los dos motores
no se enteran de que hay varias. En Python lo resuelve `_elegir_empresa()` al
cargar la configuración; en el navegador, `prepararEmpresas()` al arrancar.

Los ajustes de antes, con una sola empresa guardada como `empresa` a secas, se
meten en la lista tal cual: no hay que hacer nada.

Mirando un expediente antiguo se trabaja sobre una **copia suelta** de su
empresa, no sobre la de la lista, y Guardar se niega a hacer nada hasta que
vuelves a tus datos de ahora. Si no, abrir un expediente de marzo y darle a
guardar te machacaba la empresa con la de entonces.

### Los expedientes guardan con qué datos se hicieron

Al volver a abrir un expediente de hace meses salía con los datos de empresa de
hoy, así que el documento ya no era el que se entregó. Ahora cada expediente
guarda también la empresa, el instalador y los valores de los impresos que
tenía, y al abrirlo se recuperan. Sale un aviso arriba y un botón para volver a
tus datos de ahora; tu configuración guardada no se toca.

### El sello de versión

El navegador se guarda los `.js` y GitHub Pages le dice que puede quedárselos un
rato, así que después de publicar un arreglo se puede seguir usando la versión
de antes sin enterarse. Por eso `publicar.bat` le pone un `?v=` con la fecha y la
hora a cada módulo antes de subir, con `herramientas/sellar_version.py`. Así cada
publicación trae una dirección distinta y el navegador se la baja.

### Comprobar antes de subir

```bash
python herramientas/rastrear.py docs/plantillas/*.pdf salida/*/*.pdf
```

Reconoce DNI, NIE, CIF, CUPS, correos y móviles por su forma, mira también lo
que no se ve al abrir el PDF, y descuenta los que sí tocan: los tuyos y los del
expediente. Si sale algo, no subas nada hasta limpiarlo.

### Dos cosas que costaron encontrar

El **anexo IVE** venía con el diccionario de formulario roto, apuntando a un
objeto que no existe, así que las librerías de navegador no veían ningún campo.
Se reconstruye con `herramientas/reparar_anexo.py`, que ya está aplicado.

Las **casillas** de estos impresos usan el estado «Sí» en vez del habitual
«Yes». PyMuPDF no las marca con el atajo de siempre; pdf-lib sí.
