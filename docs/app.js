/* Boletines IRVE · interfaz de navegador
 *
 * Todo pasa aquí dentro: los datos del cliente no salen del ordenador.
 * Lo que guardas (empresa, valores técnicos, códigos postales y el historial)
 * vive en el almacenamiento de este navegador.
 */

import { generarExpediente, valoresTecnicos, calcular, distribuidoraPorCups,
         mapaMtd, mapaAnexoIve, mapaUnifilar, mapaSolicitud, mapaAutorizacion,
         mapaAnexoGaraje, celdasCie, validarCups, esEmpresa,
         aplicarOpciones, aplicarExtras } from "./motor.js?v=202612151706"
import { identificador, estado } from "./cie.js?v=202612151706"
import { buscarCodigoPostal, claveCalle, codigoUnicoDe, codigosDe, esCodigoPostal,
         indiceMunicipios, municipioDe, normalizar } from "./cp.js?v=202612151706";

const $ = (s, raiz = document) => raiz.querySelector(s);
const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
const form = $("#formulario");

/* Cualquier texto que venga del usuario y acabe en la página pasa por aquí:
   un nombre de cliente con «<» o comillas no debe poder romper la pantalla. */
const escapar = v => String(v ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));

const CLAVE_BORRADOR = "irve-borrador";
const CLAVE_AJUSTES = "irve-ajustes";
const CLAVE_EXPEDIENTES = "irve-expedientes";

const CAMPOS_TECNICOS = [
  "seccion", "material", "fases", "tipo_cable", "diametro_tubo", "num_tubos",
  "conductor_proteccion", "iga_intensidad", "iga_poder_corte",
  "dif_intensidad", "dif_sensibilidad", "dif_clase", "fusible_seguridad",
  "tipo_instalacion_di", "tipo_instalacion_circuito",
  // La planta no es un dato tecnico, pero casi siempre es la misma (-1), asi
  // que se recuerda igual que los demas y se puede cambiar cuando toque.
  "plaza_planta",
  // lo que lleve el cuadro ademas del general y el diferencial
  "extra_tipo", "extra_a",
  // La marca y el modelo del cargador. No es un dato de la linea, pero se
  // repite expediente tras expediente, asi que viene escrito y se guarda con
  // el mismo boton que los demas.
  "descripcion_punto",
];

let CFG = null;
/* Los municipios de la provincia. Si por lo que sea no se pudieran cargar, la
   aplicación sigue funcionando: el desplegable se queda con lo de la libreta,
   como antes, y el código postal con el botón de siempre. */
let INDICE_MUNICIPIOS = new Map();
const CACHE_PLANTILLAS = new Map();

/* ══════════════ guardar y recuperar ══════════════ */

const leer = (clave, defecto) => {
  try { return JSON.parse(localStorage.getItem(clave)) ?? defecto; }
  catch (e) { return defecto; }
};
const escribir = (clave, valor) => {
  try { localStorage.setItem(clave, JSON.stringify(valor)); return true; }
  catch (e) { return false; }
};

function guardarAjustes() {
  return escribir(CLAVE_AJUSTES, {
    empresas: CFG.empresas,
    empresa_activa: CFG.empresa_activa,
    empresa_predeterminada: CFG.empresa_predeterminada,
    tecnica: CFG.tecnica,
    codigos_postales: CFG.codigos_postales,
    valores_fijos_mtd: CFG.valores_fijos_mtd,
    valores_fijos_cie: CFG.valores_fijos_cie,
    extras: CFG.extras,
  });
}

/* ══════════════ arranque ══════════════ */

document.addEventListener("DOMContentLoaded", async () => {
  try {
    CFG = await (await fetch("config-inicial.json?v=202612151706")).json();
  } catch (e) {
    $("#cargando").innerHTML = "<strong>No he podido cargar la configuración.</strong> "
      + "Recarga la página.";
    return;
  }
  try {
    const municipios = await (await fetch("datos/municipios-madrid.json?v=202612151706")).json();
    INDICE_MUNICIPIOS = indiceMunicipios(municipios);
  } catch (e) {
    INDICE_MUNICIPIOS = new Map();   // se sigue pudiendo trabajar sin la lista
  }
  const guardado = leer(CLAVE_AJUSTES, null);
  const migroEmpresa = prepararEmpresas(guardado);
  if (guardado) {
    CFG.tecnica = { ...CFG.tecnica, ...guardado.tecnica };
    CFG.codigos_postales = { ...CFG.codigos_postales, ...guardado.codigos_postales };
    // Los valores de cada impreso se mezclan con los de fábrica, no los
    // sustituyen: así, si algún día se añade uno nuevo, aparece igual.
    CFG.valores_fijos_mtd = { ...CFG.valores_fijos_mtd, ...guardado.valores_fijos_mtd };
    CFG.valores_fijos_cie = { ...CFG.valores_fijos_cie, ...guardado.valores_fijos_cie };
    CFG.extras = { ...CFG.extras, ...guardado.extras };
  }

  rellenarListas();
  aplicarValoresTecnicos(CFG.tecnica);
  if (migroEmpresa || migrarLibreta() || migrarOpciones()) guardarAjustes();
  pintarLocalidades();
  pintarConfigEmpresa();
  pintarSelectorEmpresa();
  pintarPestanasDoc();
  pintarPanelDoc();
  pintarExpedientes();
  ponerFechaHoy();
  restaurarBorrador();
  anotarEsquema();
  ajustarRepresentante();
  copiarDireccionALaComunidad();
  avisarCups();
  recalcular();

  // Se traen los impresos por adelantado para que generar sea instantáneo
  precargar();
  avisarFaltaEmpresa();
});

async function precargar() {
  const caja = $("#cargando");
  try {
    await Promise.all(["MTD.pdf", "ANEXO_IVE.pdf", "UNIFILAR.pdf", "SOLICITUD.pdf",
      "AUTORIZACION.pdf", "ANEXO_GARAJE.pdf", "CIE_base.pdf"].map(n => cargarPlantilla(n)));
    await cargarPlantilla("cie_mapa.json", "json");
    caja.hidden = true;
  } catch (e) {
    caja.className = "alarma";
    caja.innerHTML = "<strong>No he podido cargar los impresos.</strong> "
      + "Comprueba tu conexión y recarga la página.";
  }
}

function cargarPlantilla(nombre, como) {
  // Se guarda la promesa, no el resultado: si pulsas Generar mientras aún se
  // están trayendo los impresos, no se descargan dos veces.
  const clave = nombre + (como || "");
  if (!CACHE_PLANTILLAS.has(clave)) {
    CACHE_PLANTILLAS.set(clave, (async () => {
      const r = await fetch("plantillas/" + nombre);
      if (!r.ok) throw new Error("No encuentro " + nombre);
      return como === "json" ? r.json() : new Uint8Array(await r.arrayBuffer());
    })().catch(err => { CACHE_PLANTILLAS.delete(clave); throw err; }));
  }
  return CACHE_PLANTILLAS.get(clave);
}

/* ══════════════ pestañas ══════════════ */

$$(".pestana").forEach(b => b.addEventListener("click", () => {
  $$(".pestana").forEach(x => x.classList.remove("activa"));
  $$(".panel").forEach(x => x.classList.remove("activa"));
  b.classList.add("activa");
  $("#panel-" + b.dataset.panel).classList.add("activa");
  window.scrollTo({ top: 0 });
}));
$("#btn-ir-config").addEventListener("click", () => $$(".pestana")[2].click());

/* ══════════════ listas ══════════════ */

const porRuta = ruta => ruta.split(".").reduce((o, k) => (o == null ? o : o[k]), CFG);

function rellenarListas() {
  $$("[data-lista]").forEach(sel => {
    const origen = porRuta(sel.dataset.lista);
    if (!origen) return;
    sel.innerHTML = "";
    // «Ninguna» primero, para las listas en las que no elegir es una opción
    if (sel.dataset.vacio) sel.add(new Option(sel.dataset.vacio, ""));
    if (Array.isArray(origen)) origen.forEach(v => sel.add(new Option(v, v)));
    else Object.entries(origen).forEach(([k, v]) =>
      sel.add(new Option(typeof v === "object" ? v.etiqueta : v, k)));
  });
  if (form.elements.esquema) form.elements.esquema.value = "2";
  prepararCabecera();
}

function aplicarValoresTecnicos(valores) {
  CAMPOS_TECNICOS.forEach(k => {
    const c = form.elements[k];
    const v = valores[k];
    if (!c || v == null || v === "") return;
    if (c.options && ![...c.options].some(o => o.value === String(v))) c.add(new Option(v, v));
    c.value = v;
  });
}

/* Al elegir qué lleva el cuadro, se propone el calibre de siempre: 32 A para
   el DPN de la línea y 16 A para el de la base schuko. Se puede cambiar. */
if (form.elements.extra_tipo) {
  form.elements.extra_tipo.addEventListener("change", e => {
    const suyo = (CFG.tipos_proteccion_extra || {})[e.target.value] || {};
    const calibre = form.elements.extra_a;
    if (calibre && !calibre.value.trim()) calibre.value = suyo.amperios || "";
    if (!e.target.value && calibre) calibre.value = "";
    guardarBorrador();
  });
}

/* La protección de cabecera: lo que queda en el cuadro general de la vivienda
   cuando las protecciones del cargador van en un subcuadro. Solo existe en los
   esquemas que diga la configuración -el 4a y el 4b-; en los demás la fila ni
   se enseña, y lo que hubiera elegido se quita para que no viaje en los datos.
   Es de cada expediente: no entra en los valores predeterminados. */
const CAMPOS_CABECERA = { cab_mag_a: "magneto_a", cab_dif_a: "dif_a", cab_dif_ma: "dif_ma" };

function prepararCabecera() {
  const suya = CFG.proteccion_cabecera || {};
  const clase = form.elements.cab_dif_clase;
  if (clase && !clase.options.length) {
    // con su opción de siempre marcada como la inicial, o al vaciar el
    // formulario el desplegable volvería a la primera de la lista
    (suya.dif_clases || ["AC", "A"]).forEach(v =>
      clase.add(new Option(v, v, v === suya.dif_clase, v === suya.dif_clase)));
  }
}

function ajustarCabecera() {
  const bloque = $("#bloque-cabecera");
  if (!bloque) return;
  const suya = CFG.proteccion_cabecera || {};
  const admite = (suya.esquemas || []).includes(form.elements.esquema.value);
  bloque.hidden = !admite;
  if (!admite) form.elements.cab_tipo.value = "";
  const puesta = !!form.elements.cab_tipo.value;
  $("#cab-valores").hidden = !puesta;
  Object.entries(CAMPOS_CABECERA).forEach(([campo, clave]) => {
    const c = form.elements[campo];
    if (!puesta) c.value = "";
    else if (!c.value.trim()) c.value = suya[clave] || "";
  });
  if (!puesta) {
    form.elements.cab_dif_clase.value = suya.dif_clase || "A";
    form.elements.cab_dif_selectivo.value = suya.dif_selectivo || "no";
  }
}

if (form.elements.cab_tipo) {
  form.elements.cab_tipo.addEventListener("change", () => {
    ajustarCabecera();
    guardarBorrador();
  });
}

form.elements.seccion.addEventListener("change", e => {
  const ajuste = (CFG.por_seccion || {})[e.target.value];
  if (!ajuste) return;
  Object.entries(ajuste).forEach(([k, v]) => {
    const c = form.elements[k];
    if (c && [...c.options].some(o => o.value === v)) c.value = v;
  });
  recalcular();
});

/* ══════════════ códigos postales ══════════════ */

/* Un municipio puede tener muchos códigos postales, así que no se recuerdan por
   localidad -eso hacía que la segunda instalación del mismo pueblo heredara el
   código de la primera- sino por calle. Y para acertar a la primera se le puede
   preguntar al callejero oficial del IGN, que lo sabe por calle y número. */

const CAMPOS_DIRECCION = {
  titular: { via: "titular_tipo_via", nombre: "titular_nombre_via",
             numero: "titular_numero", localidad: "titular_localidad",
             provincia: "titular_provincia", cp: "titular_cp" },
  empl: { via: "empl_tipo_via", nombre: "empl_nombre_via",
          numero: "empl_numero", localidad: "empl_localidad",
          provincia: "empl_provincia", cp: "empl_cp" },
  cp: { localidad: "cp_localidad", cp: "cp_cp" },
};

const valor = nombre => {
  const c = form.elements[nombre];
  return c ? String(c.value || "").trim() : "";
};

function direccionDe(pre) {
  const c = CAMPOS_DIRECCION[pre] || {};
  return {
    tipoVia: valor(c.via), nombreVia: valor(c.nombre), numero: valor(c.numero),
    municipio: valor(c.localidad), provincia: valor(c.provincia),
  };
}

const claveDe = pre => {
  const d = direccionDe(pre);
  return claveCalle(d.municipio, d.tipoVia, d.nombreVia);
};

/* La libreta guarda calle → código postal. Lo de antes, localidad → código, se
   convierte en sugerencias del municipio: no se borra, pero deja de rellenarse
   solo, porque era justo lo que fallaba. */
function libreta() {
  return CFG.codigos_postales || (CFG.codigos_postales = {});
}

function migrarLibreta() {
  const vieja = libreta();
  let cambio = false;
  for (const [clave, cp] of Object.entries(vieja)) {
    if (clave.includes("|")) continue;              // ya es de las nuevas
    delete vieja[clave];
    vieja[`${normalizar(clave)}|`] = cp;            // solo para sugerir
    cambio = true;
  }
  return cambio;
}

/* El desplegable de Localidad: los 179 municipios de la provincia, que vienen
   dentro de la aplicación, y los que hayas escrito tú aunque no estén en la
   lista -una pedanía, un nombre de otra manera-. Los de la lista mandan: si el
   tuyo es el mismo escrito sin tildes, no sale dos veces. */
function pintarLocalidades() {
  const lista = $("#lista-localidades");
  if (!lista) return;
  const oficiales = [...INDICE_MUNICIPIOS.values()].map(m => m.nombre);
  const suyos = [...new Set(Object.keys(libreta()).map(municipioDe))]
    .filter(n => n && !INDICE_MUNICIPIOS.has(normalizar(n)));
  lista.innerHTML = "";
  [...oficiales, ...suyos].sort()
    .forEach(n => lista.appendChild(new Option(n, n)));
}

/* Las sugerencias de cada casilla: los códigos que ya has usado en ese
   municipio. Si hay más de uno, ahí se ve que hay que elegir. */
function pintarSugerencias(pre) {
  const lista = $(`#cps-${pre}`);
  if (!lista) return;
  const municipio = valor((CAMPOS_DIRECCION[pre] || {}).localidad);
  lista.innerHTML = "";
  codigosDe(libreta(), municipio)
    .forEach(cp => lista.appendChild(new Option(cp, cp)));
}

function avisarCp(texto, error = false) {
  const caja = $("#aviso-cp");
  if (!caja) return;
  caja.textContent = texto || "";
  caja.classList.toggle("error", !!error);
}

/* Al salir de la localidad o de la calle: si esa calle ya se usó, se pone su
   código. Nunca se rellena a partir del municipio solo. */
/* Lo que escribe aqui esta misma funcion, para saber si se puede borrar. */
const MIO_CP = /^\d{5} es el único código postal/;

function completarCodigoPostal(pre) {
  pintarSugerencias(pre);
  const campo = form.elements[(CAMPOS_DIRECCION[pre] || {}).cp];
  if (!campo || campo.value.trim()) return;
  // Primero lo que recuerdas de esa calle, que es lo más fino. Si no hay nada,
  // el del municipio, y solo si tiene uno: con varios no se inventa ninguno.
  const municipio = valor((CAMPOS_DIRECCION[pre] || {}).localidad);
  const guardado = libreta()[claveDe(pre)];
  const cp = esCodigoPostal(guardado)
    ? guardado
    : codigoUnicoDe(INDICE_MUNICIPIOS, municipio);
  if (!esCodigoPostal(cp)) {
    // Que no se quede en pantalla el aviso del municipio anterior diciendo
    // que su codigo es el unico. Lo del boton del callejero no se toca.
    if (MIO_CP.test($("#aviso-cp").textContent || "")) avisarCp("");
    return;
  }
  if (cp !== guardado) {
    avisarCp(`${cp} es el único código postal de ${municipio}. `
      + "Si tu calle tiene otro, escríbelo o usa el botón.");
  }
  campo.value = cp;
  campo.classList.add("recordado");
  setTimeout(() => campo.classList.remove("recordado"), 1500);
  // Se ha escrito a mano en el campo, sin teclear: el escuchador de 'input' no
  // se entera, asi que hay que avisar aqui o la comunidad se queda atras.
  copiarDireccionALaComunidad();
}

Object.keys(CAMPOS_DIRECCION).forEach(pre => {
  const c = CAMPOS_DIRECCION[pre];
  [c.localidad, c.nombre, c.via].filter(Boolean).forEach(nombre => {
    const campo = form.elements[nombre];
    if (!campo) return;
    campo.addEventListener("change", () => completarCodigoPostal(pre));
    campo.addEventListener("blur", () => completarCodigoPostal(pre));
  });
});

/* El botón: se lo pregunta al callejero oficial. Es lo único de la aplicación
   que sale de este ordenador, por eso hay que pulsarlo a mano y por eso solo
   sale la dirección: ni el nombre, ni el DNI, ni el teléfono de nadie. */
$$(".buscar-cp").forEach(boton => {
  boton.addEventListener("click", async () => {
    const pre = boton.dataset.cp;
    const campo = form.elements[(CAMPOS_DIRECCION[pre] || {}).cp];
    const direccion = direccionDe(pre);
    boton.disabled = true;
    const antes = boton.textContent;
    boton.textContent = "…";
    avisarCp("Preguntando al callejero del IGN. Solo sale la dirección.");
    try {
      const r = await buscarCodigoPostal(direccion);
      if (!r.ok) {
        avisarCp(`No he podido: ${r.motivo}. Escríbelo a mano.`, true);
        return;
      }
      const [primera, ...otras] = r.opciones;
      if (campo) campo.value = primera.cp;
      copiarDireccionALaComunidad();   // igual que arriba: no hay 'input'
      let cambio = apuntarCodigo(claveDe(pre), primera.cp);
      // Los demás códigos de esa calle se apuntan como sugerencia del
      // municipio, para tenerlos a mano la próxima vez.
      r.opciones.forEach(o => {
        cambio = apuntarCodigo(`${normalizar(o.municipio)}|`, o.cp) || cambio;
      });
      if (cambio) { guardarAjustes(); pintarLocalidades(); }
      pintarSugerencias(pre);
      // Se enseña la dirección y el municipio con los que ha contestado, para
      // que se vea que es tu calle y tu pueblo: la misma calle existe en medio
      // país y el callejero ofrece las de fuera sin avisar.
      // La dirección del callejero ya suele traer el municipio detrás; solo se
      // añade cuando no está, para no decirlo dos veces.
      const yaLoDice = normalizar(primera.direccion)
        .includes(normalizar(primera.municipio));
      const donde = primera.direccion
        + (yaLoDice ? "" : ` (${primera.municipio})`)
        + (primera.exacto ? "" : ", que es el portal más cercano que conoce");
      avisarCp(otras.length
        ? `${primera.cp}, por ${donde}. Esa calle también tiene `
          + `${otras.map(o => o.cp).join(" y ")}: comprueba cuál es tu portal.`
        : `${primera.cp}, por ${donde}.`);
    } finally {
      boton.disabled = false;
      boton.textContent = antes;
    }
  });
});

function apuntarCodigo(clave, cp) {
  if (!clave || !esCodigoPostal(cp)) return false;
  if (libreta()[clave] === cp) return false;
  libreta()[clave] = cp;
  return true;
}

/* Al generar el expediente se apunta el código de cada calle usada. */
function aprenderCodigosPostales() {
  let cambio = false;
  for (const pre of ["titular", "empl"]) {
    const cp = valor((CAMPOS_DIRECCION[pre] || {}).cp).replace(/\D/g, "");
    const municipio = normalizar(valor(CAMPOS_DIRECCION[pre].localidad));
    cambio = apuntarCodigo(claveDe(pre), cp) || cambio;
    if (municipio) cambio = apuntarCodigo(`${municipio}|`, cp) || cambio;
  }
  if (cambio) { guardarAjustes(); pintarLocalidades(); }
}

/* ══════════════ mostrar y ocultar ══════════════ */

$("#mismo_domicilio").addEventListener("change", e => {
  $("#bloque-emplazamiento").hidden = e.target.checked;
});
/* Una empresa no tiene apellidos y no firma sola: firma su representante
   legal. En cuanto el NIF o el nombre la delatan se abre su bloque, se dejan
   de pedir los apellidos del titular y se piden los del representante.

   El bloque tampoco se cierra si ya hay algo escrito: un representante puesto
   a mano -una persona que actúa por otra- no se esconde porque el NIF diga
   que el titular es una persona. */
const CAMPOS_REPRESENTANTE = ["repre_nif", "repre_apellido1", "repre_nombre"];

function ajustarRepresentante() {
  const empresa = esEmpresa(datosFormulario());
  const escrito = CAMPOS_REPRESENTANTE.some(n => (form.elements[n].value || "").trim());
  $("#bloque-representante").hidden = !empresa && !escrito;
  form.elements.titular_apellido1.required = !empresa;
  $("#obl-apellido1").hidden = empresa;
  CAMPOS_REPRESENTANTE.forEach(n => { form.elements[n].required = empresa; });
}

/* El garaje está donde está la instalación, así que la comunidad que lo tiene
   es de ese mismo municipio. Estos tres se copian de la dirección de la
   instalación -que a su vez puede ser la del titular, si está marcada la
   casilla- y se dejan de copiar en cuanto se escriben a mano, por si alguna
   vez no coinciden. */
const COMUNIDAD_COPIA = {
  cp_localidad: "empl_localidad", cp_cp: "empl_cp", cp_provincia: "empl_provincia",
};

function copiarDireccionALaComunidad() {
  const d = datosFormulario();
  for (const [suyo, deDonde] of Object.entries(COMUNIDAD_COPIA)) {
    const campo = form.elements[suyo];
    if (campo.dataset.tocado) continue;
    campo.value = d[deDonde] || "";
  }
}

$("#incluir_anexo_garaje").addEventListener("change", e => {
  $("#bloque-cp").hidden = !e.target.checked;
  $("#pista-cp").hidden = !e.target.checked;
  if (e.target.checked) copiarDireccionALaComunidad();
});

/* ══════════════ lo que cambia con el esquema ══════════════ */

/* Hay esquemas que no son solo un número en el CIE: cambian el expediente. El
   4a es el de vivienda unifamiliar, y una casa no tiene plaza numerada ni
   planta de garaje, tiene el contador en un CPM y el garaje es suyo.

   Qué cambia cada esquema no está aquí: se declara en la configuración, en
   `por_esquema`, igual que `por_seccion` declara qué protecciones van con cada
   sección. Cada regla dice qué campos se vacían (`vaciar`), qué valores se
   proponen (`poner`), qué se marca distinto en el MTD (`mtd`) y qué nota se
   enseña (`nota`). */
const reglaDe = esquema => (CFG.por_esquema || {})[esquema] || null;

/* El esquema cuya regla está puesta ahora mismo en el formulario. Hace falta
   para poder deshacerla: el desplegable solo dice a cuál se va, no de cuál se
   viene. */
let ESQUEMA_PUESTO = "";

/* El valor «de siempre» de un campo: su predeterminado técnico si lo tiene
   -la planta- y, si no, el que trae el formulario recién abierto. */
function valorHabitual(nombre) {
  if (CAMPOS_TECNICOS.includes(nombre) && CFG.tecnica[nombre] != null) {
    return CFG.tecnica[nombre];
  }
  const c = form.elements[nombre];
  if (!c) return "";
  if (c.options) {
    const inicial = [...c.options].find(o => o.defaultSelected) || c.options[0];
    return inicial ? inicial.value : "";
  }
  return c.defaultValue || "";
}

/* Pone un valor, salvo que sea un desplegable que no lo tiene: una regla mal
   escrita no debe dejar el campo en blanco. */
function ponerCampo(nombre, valor) {
  const c = form.elements[nombre];
  if (!c) return;
  if (c.options && ![...c.options].some(o => o.value === String(valor))) return;
  c.value = valor;
}

function pintarNotaEsquema() {
  const caja = $("#aviso-esquema");
  if (!caja) return;
  const regla = reglaDe(form.elements.esquema.value);
  caja.textContent = regla ? (regla.nota || "") : "";
  caja.hidden = !caja.textContent;
}

/* Al cambiar de esquema. Primero se deshace lo que puso el anterior y luego se
   pone lo del nuevo: así, elegir el 4a por error y volver al 2 deja el
   formulario como recién abierto, y no un garaje comunitario sin planta y con
   el contador en un CPM. */
function cambiarDeEsquema(nuevo) {
  const anterior = reglaDe(ESQUEMA_PUESTO);
  if (anterior) {
    [...(anterior.vaciar || []), ...Object.keys(anterior.poner || {})]
      .forEach(n => ponerCampo(n, valorHabitual(n)));
    Object.keys(anterior.mtd || {}).forEach(g => {
      if (form.elements["mtd_" + g]) form.elements["mtd_" + g].value = "";
    });
  }
  const regla = reglaDe(nuevo);
  if (regla) {
    (regla.vaciar || []).forEach(n => {
      if (form.elements[n]) form.elements[n].value = "";
    });
    Object.entries(regla.poner || {}).forEach(([n, v]) => ponerCampo(n, v));
    Object.entries(regla.mtd || {}).forEach(([g, v]) => {
      if (form.elements["mtd_" + g]) form.elements["mtd_" + g].value = v;
    });
  }
  ESQUEMA_PUESTO = nuevo;
  pintarNotaEsquema();
  ajustarCabecera();
}

/* Borra lo que el expediente marcaba por su cuenta en el MTD.

   Hay que hacerlo a mano: `form.reset()` no vacía un campo oculto -para el
   navegador su valor de ahora ES su valor inicial-, así que al vaciar el
   formulario después de un 4a el siguiente expediente, del esquema que fuera,
   seguía marcando «CPM-Armario Fachada» en el MTD sin que se viera en ningún
   sitio. */
function olvidarLoDelMtd() {
  $$('input[type="hidden"][name^="mtd_"]').forEach(c => { c.value = ""; });
}

/* Cuando el esquema llega ya puesto -un borrador, un expediente que se
   reabre, el formulario recién vaciado- no se aplica nada: los datos que
   vienen mandan. Solo se apunta cuál es y se enseña su nota. */
function anotarEsquema() {
  ESQUEMA_PUESTO = form.elements.esquema.value;
  pintarNotaEsquema();
  ajustarCabecera();
}

/* ══════════════ cálculo en vivo ══════════════ */

function recalcular() {
  const datos = datosFormulario();
  const tec = valoresTecnicos(datos, CFG);
  const c = calcular(datos, tec, CFG);
  const limite = CFG.calculo.caida_maxima_porcentaje;
  const es = (n, u) => n.toFixed(2).replace(".", ",") + " " + u;

  $("#calc-i").textContent = c.intensidad ? es(c.intensidad, "A") : "—";
  $("#calc-adm").textContent = es(c.pot_max_admisible, "kW");
  $("#calc-v").textContent = c.caida_v ? es(c.caida_v, "V") : "—";
  $("#calc-p").textContent = c.caida_v ? es(c.caida_pct, "%") : "—";

  const excedido = c.caida_pct > limite;
  const flojo = c.potencia_kw > c.pot_max_admisible + 0.01;
  $("#calculo").classList.toggle("pasado", excedido || flojo);
  $("#calc-limite").textContent = flojo
    ? `El cargador pide más de lo que admite una protección de ${c.intensidad_proteccion} A`
    : excedido ? `Pasa del ${limite} % que admite la ITC-BT-52`
      : `Límite ITC-BT-52: ${limite} %`;
}

// 'input' ya salta también en los desplegables y las casillas, así que con un
// solo escuchador basta. Con los dos, cada cambio recalculaba y guardaba dos
// veces.
form.addEventListener("input", e => {
  recalcular();
  if (e.target.name === "cups") { ponerDistribuidora(); avisarCups(); }
  if (e.target.name === "esquema") cambiarDeEsquema(e.target.value);
  if (/^titular_(nif|nombre)$|^repre_/.test(e.target.name || "")) ajustarRepresentante();
  if (e.target.name in COMUNIDAD_COPIA) e.target.dataset.tocado = "1";
  else if (/^(empl|titular)_(localidad|cp|provincia)$/.test(e.target.name || "")) {
    copiarDireccionALaComunidad();
  }
  guardarBorrador();
});

function ponerDistribuidora() {
  form.elements.distribuidora.value = distribuidoraPorCups(form.elements.cups.value, CFG);
}

/* El CUPS, comprobado segun se escribe.

   Las dos letras del final son la cuenta de control de las dieciocho cifras de
   delante, asi que una tecla mal se caza aqui mismo. Antes el aviso salia al
   generar, con los documentos ya descargados; ahora se ve mientras se escribe
   y al pulsar Generar se pregunta antes de seguir.

   La regla no se repite: se pregunta al motor, que es quien la sabe. */
function avisarCups() {
  const caja = $("#aviso-cups");
  if (!caja) return;
  const r = validarCups(form.elements.cups.value);
  caja.classList.toggle("bien", r.valido === true);
  caja.classList.toggle("mal", r.valido === false);
  caja.textContent = r.valido === true
    ? "CUPS correcto: las dos letras del final cuadran."
    : r.valido === false
      ? "Ese CUPS no es válido: las dos letras del final no cuadran con las cifras."
      : "";
}

/* ══════════════ borrador ══════════════ */

function datosFormulario() {
  const d = {};
  new FormData(form).forEach((v, k) => { d[k] = v; });
  d.incluir_anexo_garaje = $("#incluir_anexo_garaje").checked;
  d.mismo_domicilio = $("#mismo_domicilio").checked;
  if (d.mismo_domicilio) {
    ["tipo_via", "nombre_via", "numero", "bloque", "escalera", "piso", "puerta",
      "localidad", "cp", "provincia"].forEach(k => { d["empl_" + k] = d["titular_" + k] || ""; });
  }
  return d;
}

let relojBorrador = null;
function guardarBorrador() {
  clearTimeout(relojBorrador);
  relojBorrador = setTimeout(() => escribir(CLAVE_BORRADOR, datosFormulario()), 400);
}

function restaurarBorrador() {
  const d = leer(CLAVE_BORRADOR, null);
  if (d) cargarDatos(d, false);
}

function cargarDatos(d, avisar = true) {
  aplicarValoresTecnicos(d);
  // Lo que el expediente marca por su cuenta en el MTD. Uno hecho antes de que
  // esto existiera no trae la clave: hay que vaciarla a mano, o se quedaría la
  // del expediente que hubiera en pantalla.
  olvidarLoDelMtd();
  // Lo que el esquema de ESTE expediente deja en blanco se queda en blanco.
  const enBlanco = (reglaDe(d.esquema) || {}).vaciar || [];
  Object.entries(d).forEach(([k, v]) => {
    const campo = form.elements[k];
    if (!campo || campo.type === "checkbox") return;
    // Un valor tecnico que llega vacio no deja el hueco en blanco: vuelve el
    // predeterminado. Pasa con los borradores y los expedientes de antes de
    // que ese campo existiera -la marca y el modelo del cargador-, que traen
    // la clave escrita y vacia. En un expediente antiguo, el predeterminado es
    // el que se guardo con el, asi que sigue saliendo lo que salio aquel dia.
    //
    // Salvo los que el esquema vacía a propósito: la planta de una vivienda
    // unifamiliar llega vacía porque no hay planta, y no debe volver el «-1».
    const vacio = v == null || String(v).trim() === "";
    campo.value = (vacio && CAMPOS_TECNICOS.includes(k) && !enBlanco.includes(k))
      ? (CFG.tecnica[k] ?? "")
      : (v ?? "");
  });
  $("#incluir_anexo_garaje").checked = !!d.incluir_anexo_garaje;
  $("#bloque-cp").hidden = !d.incluir_anexo_garaje;
  $("#pista-cp").hidden = !d.incluir_anexo_garaje;
  // Antes esto se adivinaba comparando el nombre de la vía, y con dos
  // direcciones en la misma calle y distinto número cambiaba el emplazamiento
  // sin decir nada. Ahora se guarda; la comparación queda solo para borradores
  // de antes de este cambio.
  const mismo = d.mismo_domicilio !== undefined
    ? !!d.mismo_domicilio
    : (!d.empl_nombre_via || d.empl_nombre_via === d.titular_nombre_via);
  $("#mismo_domicilio").checked = mismo;
  $("#bloque-emplazamiento").hidden = mismo;
  ponerDistribuidora();
  avisarCups();
  anotarEsquema();
  ajustarRepresentante();
  // Lo que venga guardado manda: si trae algo escrito, no se pisa.
  for (const suyo of Object.keys(COMUNIDAD_COPIA)) {
    if (String(d[suyo] ?? "").trim()) form.elements[suyo].dataset.tocado = "1";
    else delete form.elements[suyo].dataset.tocado;
  }
  copiarDireccionALaComunidad();
  recalcular();
  if (avisar) { $$(".pestana")[0].click(); window.scrollTo({ top: 0, behavior: "smooth" }); }
}

function ponerFechaHoy() {
  const c = form.elements.fecha;
  if (!c.value) c.value = new Date().toISOString().slice(0, 10);
}

/* ══════════════ generar ══════════════ */

form.addEventListener("submit", async e => {
  e.preventDefault();
  const btn = $("#btn-generar");
  btn.disabled = true;
  btn.textContent = "Generando…";
  $("#resultado").hidden = true;

  // Con el CUPS mal, lo normal es que sea una tecla: se pregunta antes de
  // generar, no se bloquea. Un CIE sin CUPS sale como INCOMPLETO, y eso a
  // veces se entrega a propósito, mientras llega el dato.
  const cups = validarCups(form.elements.cups.value);
  if (cups.valido !== true) {
    const motivo = cups.valido === false
      ? "El CUPS no es válido: las dos letras del final no cuadran con las cifras."
      : "No has escrito el CUPS, así que el CIE saldrá como «CIE INCOMPLETO».";
    if (!confirm(`${motivo}\n\n¿Generar los documentos igualmente?`)) {
      btn.disabled = false;
      btn.textContent = "Generar documentos";
      form.elements.cups.focus();
      return;
    }
  }

  // Se capturan los datos una sola vez: el formulario sigue siendo editable
  // mientras se genera, y lo que se archive tiene que ser lo que salió impreso.
  const datos = datosFormulario();
  let r;
  if (!window.PDFLib || !window.JSZip) {
    r = { error: "No se han podido cargar las librerías de PDF. Comprueba la "
                 + "conexión y recarga la página." };
  } else {
    try {
      r = await generarExpediente(datos, CFG, cargarPlantilla, window.PDFLib);
    } catch (err) {
      r = { error: String(err).slice(0, 200) };
    }
  }
  btn.disabled = false;
  btn.textContent = "Generar documentos";
  mostrarResultado(r, datos);

  if (!r.error) {
    aprenderCodigosPostales();
    guardarExpediente(r.carpeta, datos, r.identificador);
  }
});

function descargar(nombre, bytes, tipo = "application/pdf") {
  const url = URL.createObjectURL(new Blob([bytes], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function descargarZip(r, datos) {
  const zip = new window.JSZip();
  const carpeta = zip.folder(r.carpeta);
  r.documentos.filter(d => d.ok).forEach(d => carpeta.file(d.nombre, d.bytes));
  carpeta.file("datos.json", JSON.stringify(datos || datosFormulario(), null, 2));
  const blob = await zip.generateAsync({ type: "blob" });
  descargar(r.carpeta + ".zip", blob, "application/zip");
}

function mostrarResultado(r, datos) {
  const caja = $("#resultado");
  caja.hidden = false;
  caja.classList.toggle("fallo", !!r.error);

  if (r.error) {
    caja.innerHTML = `<h3>No he podido generar el expediente</h3><p>${escapar(r.error)}</p>`;
    return;
  }

  const docs = r.documentos.map((d, i) => {
    const marca = d.ok ? '<span class="marca-ok">✓</span>' : '<span class="marca-no">✗</span>';
    const extra = d.estado ? ` — <em>${escapar(d.estado)}</em>`
      : (d.error ? ` — ${escapar(d.error)}` : "");
    const sinEscribir = (d.faltan && d.faltan.length)
      ? ` <span class="marca-no">${d.faltan.length} campos sin escribir: `
        + `${escapar(d.faltan.slice(0, 4).join(", "))}</span>` : "";
    const enlace = d.ok
      ? ` <button type="button" class="enlace" data-doc="${i}">descargar</button>` : "";
    return `<li>${marca} ${escapar(d.nombre)}${extra}${sinEscribir}${enlace}</li>`;
  }).join("");

  const avisos = (r.avisos && r.avisos.length)
    ? `<div class="avisos"><strong>Revisa esto:</strong><ul>${
      r.avisos.map(a => `<li>${escapar(a)}</li>`).join("")}</ul></div>` : "";

  const c = r.calculo || {};
  caja.innerHTML = `
    <h3>Expediente generado</h3>
    <p class="ruta">${escapar(r.carpeta)}</p>
    ${r.identificador ? `<p class="pista">Identificador del CIE:
       <b>${escapar(r.identificador)}</b></p>` : ""}
    <p class="pista">Intensidad ${String(c.intensidad).replace(".", ",")} A ·
       caída ${String(c.caida_v).replace(".", ",")} V
       (${String(c.caida_pct).replace(".", ",")} %)</p>
    <ul>${docs}</ul>
    ${avisos}
    <div class="barra-accion" style="margin-top:16px">
      <button class="principal" id="btn-zip">Descargar todo en un ZIP</button>
    </div>`;

  $("#btn-zip").addEventListener("click", () => descargarZip(r, datos).catch(err => {
    alert("No he podido armar el ZIP: " + err
      + ". Puedes descargar los documentos uno a uno.");
  }));
  $$("[data-doc]", caja).forEach(b => b.addEventListener("click", () => {
    const d = r.documentos[Number(b.dataset.doc)];
    descargar(d.nombre, d.bytes);
  }));
  caja.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

$("#btn-limpiar").addEventListener("click", () => {
  if (!confirm("¿Vaciar todos los campos del formulario?")) return;
  if (MIRANDO_ANTIGUO) aplicarConfiguracion(configuracionGuardada(), false);
  // Vaciar es empezar de cero: vuelve a firmar la predeterminada.
  if (!MIRANDO_ANTIGUO && empresaPorId(CFG.empresa_predeterminada)) {
    CFG.empresa_activa = CFG.empresa_predeterminada;
    CFG.empresa = empresaElegida();
  }
  form.reset();
  olvidarLoDelMtd();
  pintarSelectorEmpresa();
  pintarConfigEmpresa();
  guardarAjustes();
  localStorage.removeItem(CLAVE_BORRADOR);
  rellenarListas();
  aplicarValoresTecnicos(CFG.tecnica);
  form.elements.titular_provincia.value = "MADRID";
  // form.reset() devuelve las casillas a su estado inicial, pero no oculta ni
  // enseña los bloques que dependen de ellas
  $("#bloque-emplazamiento").hidden = $("#mismo_domicilio").checked;
  $("#bloque-cp").hidden = !$("#incluir_anexo_garaje").checked;
  $("#pista-cp").hidden = !$("#incluir_anexo_garaje").checked;
  ponerFechaHoy();
  $("#resultado").hidden = true;
  avisarCups();
  anotarEsquema();
  recalcular();
});

/* ══════════════ expedientes ══════════════ */

/* Lo que hay que guardar con cada expediente ademas de los datos del cliente:
   con que empresa y con que valores de los impresos se hizo. Si no, al volver
   a abrirlo meses despues sale con los datos de hoy -otro instalador, otro
   número de registro- y el documento ya no es el que se entregó. */
function configuracionDeAhora() {
  return {
    empresa: { ...CFG.empresa },
    valores_fijos_mtd: { ...CFG.valores_fijos_mtd },
    valores_fijos_cie: { ...CFG.valores_fijos_cie },
    extras: JSON.parse(JSON.stringify(CFG.extras || {})),
  };
}

function guardarExpediente(carpeta, datos, identificador) {
  const lista = leer(CLAVE_EXPEDIENTES, []);
  const sinEste = lista.filter(x => x.carpeta !== carpeta);
  sinEste.unshift({ carpeta, datos, identificador: identificador || "",
                    config: configuracionDeAhora(),
                    cuando: new Date().toISOString() });
  escribir(CLAVE_EXPEDIENTES, sinEste.slice(0, 60));
  pintarExpedientes();
}

/* La configuración que es tuya de verdad, la que está guardada. Se usa para
   volver a ella cuando dejas de mirar un expediente antiguo. */
function configuracionGuardada() {
  const g = leer(CLAVE_AJUSTES, null) || {};
  const lista = Array.isArray(g.empresas) ? g.empresas
                                          : (g.empresa ? [g.empresa] : []);
  return {
    empresa: lista.find(e => e.id === g.empresa_activa) || lista[0] || {},
    valores_fijos_mtd: g.valores_fijos_mtd || {},
    valores_fijos_cie: g.valores_fijos_cie || {},
    extras: g.extras || {},
  };
}

let MIRANDO_ANTIGUO = false;

function aplicarConfiguracion(c, antiguo) {
  if (!c) return false;
  // Mirando un expediente antiguo se trabaja sobre una copia suelta: así sus
  // datos de entonces no se cuelan en la empresa que tienes guardada. Al volver
  // a lo tuyo se apunta otra vez a la de la lista.
  MIRANDO_ANTIGUO = !!antiguo;
  CFG.empresa = antiguo ? { ...empresaVacia(), ...c.empresa } : empresaElegida();
  CFG.valores_fijos_mtd = { ...CFG.valores_fijos_mtd, ...c.valores_fijos_mtd };
  CFG.valores_fijos_cie = { ...CFG.valores_fijos_cie, ...c.valores_fijos_cie };
  if (c.extras) CFG.extras = JSON.parse(JSON.stringify(c.extras));
  pintarConfigEmpresa();
  pintarSelectorEmpresa();
  pintarPestanasDoc();
  pintarPanelDoc();
  $("#volver-a-lo-mio").hidden = !antiguo;
  return true;
}

function pintarExpedientes() {
  const ul = $("#lista-expedientes");
  const lista = leer(CLAVE_EXPEDIENTES, []);
  ul.innerHTML = lista.length ? "" : '<li class="pista">Todavía no has generado ninguno.</li>';
  lista.forEach(x => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.textContent = x.carpeta.replace(/_/g, " ");
    b.addEventListener("click", () => {
      cargarDatos(x.datos);
      const hay = aplicarConfiguracion(x.config, true);
      avisar("#aviso-expediente", hay
        ? "Recuperado con los datos de empresa que tenía cuando se hizo."
        : "Este expediente es de antes de guardar la empresa: sale con los "
          + "datos de ahora.", 6000);
    });
    li.appendChild(b);
    ul.appendChild(li);
  });
}

$("#btn-vaciar-expedientes").addEventListener("click", () => {
  if (!confirm("¿Borrar el historial de expedientes? Los PDF que ya te descargaste no se tocan.")) return;
  localStorage.removeItem(CLAVE_EXPEDIENTES);
  pintarExpedientes();
});

/* ══════════════ configuración ══════════════ */

/* El emplazamiento y la ubicación eran dos valores sueltos con una X dentro.
   Ahora son filas de opciones, con su nombre, y la X la pone el motor en la
   elegida vaciando las demás. Lo viejo se quita para que no quede en la
   pantalla un ajuste que ya no hace nada. */
function migrarOpciones() {
  const f = CFG.valores_fijos_mtd || {};
  let cambio = false;
  for (const viejo of ["emplazamiento_planta_baja", "ubicacion_centralizacion_modular"]) {
    if (viejo in f) { delete f[viejo]; cambio = true; }
  }
  return cambio;
}

/* ══════════════ las empresas instaladoras ══════════════ */

/* Se puede tener más de una: el mismo programa hace boletines de una empresa o
   de otra. Lo que cambia entre ellas es el bloque entero -razón social, NIF,
   registro industrial, el instalador y su número de certificado-, así que cada
   una se guarda completa y se elige cuál firma antes de generar.

   El resto del programa sigue leyendo `CFG.empresa`, que es la elegida en cada
   momento. Así ni los impresos ni el motor se enteran de que hay varias. */

const nombreEmpresa = e => ((e || {}).razon_social || "").trim() || "Sin nombre";

/* Una empresa recién puesta: todos los huecos que piden los impresos, vacíos.
   Salen de las etiquetas, que son las que se pintan en la pantalla, para que no
   haya dos listas de campos que se puedan desparejar. */
const empresaVacia = () => {
  const e = {};
  Object.keys(ETIQUETAS_EMPRESA).forEach(k => { e[k] = ""; });
  return e;
};

const nuevoIdEmpresa = () =>
  "emp-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const empresaPorId = id => (CFG.empresas || []).find(e => e.id === id) || null;

const empresaElegida = () => empresaPorId(CFG.empresa_activa) || CFG.empresas[0];

/* Monta la lista al arrancar. Antes solo había una empresa, guardada como
   `empresa` a secas: si es lo que hay, se mete en la lista tal cual y no se
   pierde nada. */
function prepararEmpresas(guardado) {
  const plantilla = empresaVacia();
  const g = guardado || {};
  let lista = Array.isArray(g.empresas) ? g.empresas : null;
  if (!lista || !lista.length) lista = [{ ...plantilla, ...(g.empresa || {}) }];
  // Cada una con todos sus huecos, por si algún día se añade un campo nuevo, y
  // con un identificador propio que no cambia aunque se cambie el nombre.
  CFG.empresas = lista.map(e => ({ ...plantilla, ...e, id: e.id || nuevoIdEmpresa() }));
  // Dos cosas distintas que antes eran una sola:
  //   - la PREDETERMINADA, que se elige en Configuracion y es la que sale al
  //     abrir el programa y al vaciar el formulario;
  //   - la ACTIVA, la de este expediente, que se elige en el desplegable de
  //     arriba y no toca la predeterminada.
  // Quien tenga ajustes de antes no trae predeterminada: se toma la activa que
  // hubiera, que es justo la que estaba usando.
  CFG.empresa_predeterminada = empresaPorId(g.empresa_predeterminada)
    ? g.empresa_predeterminada
    : (empresaPorId(g.empresa_activa) ? g.empresa_activa : CFG.empresas[0].id);
  CFG.empresa_activa = CFG.empresa_predeterminada;
  CFG.empresa = empresaElegida();
  // Si venia de unos ajustes sin predeterminada, hay que dejarla escrita: si
  // no, al recargar se volveria a sacar de la activa, que para entonces seria
  // la del ultimo expediente, y la predeterminada iria cambiando sola.
  return !empresaPorId(g.empresa_predeterminada);
}

/* Hacer predeterminada la empresa que se esta mirando en Configuracion. Desde
   aqui tambien pasa a ser la del expediente que haya empezado: si acabas de
   decir que firma esta, lo normal es que firme esta. */
function hacerPredeterminada(id) {
  recogerEmpresa();
  if (!empresaPorId(id)) return;
  CFG.empresa_predeterminada = id;
  CFG.empresa_activa = id;
  CFG.empresa = empresaElegida();
  guardarAjustes();
  pintarConfigEmpresa();
  pintarSelectorEmpresa();
  avisarFaltaEmpresa();
}

/* Recoge lo que hay escrito en la pestaña abierta. Se llama antes de cambiar de
   empresa y antes de añadir o borrar, para no perder lo tecleado. */
/* Lo tecleado en Configuracion se guarda en la empresa QUE SE ESTA VIENDO, no
   en la que diga `empresa_activa`. Son dos cosas que pueden separarse un
   momento -al vaciar el formulario vuelve a firmar la predeterminada mientras
   la pantalla sigue en otra pestaña- y, cuando se separaban, lo escrito de una
   empresa se copiaba encima de la otra. */
let EMPRESA_EN_PANTALLA = null;

function recogerEmpresa() {
  if (MIRANDO_ANTIGUO) return;
  const suya = empresaPorId(EMPRESA_EN_PANTALLA) || empresaElegida();
  $$("[data-empresa]").forEach(i => { suya[i.dataset.empresa] = i.value; });
}

/* La empresa de ESTE expediente. No toca la predeterminada: para eso esta el
   boton de Configuracion. */
function elegirEmpresa(id) {
  recogerEmpresa();
  if (!empresaPorId(id)) return;
  CFG.empresa_activa = id;
  CFG.empresa = empresaElegida();
  guardarAjustes();
  pintarConfigEmpresa();
  pintarSelectorEmpresa();
  avisarFaltaEmpresa();
}

/* El cartel de "antes de nada, pon los datos de tu empresa". Sale cuando la
   empresa elegida todavía no tiene ni razón social. */
const avisarFaltaEmpresa = () => {
  const cartel = $("#sin-empresa");
  if (cartel) cartel.hidden = !!(CFG.empresa.razon_social || "").trim();
};

/* El selector de arriba del formulario. Con una sola empresa no sale: no hay
   nada que elegir y solo estorbaría. */
function pintarSelectorEmpresa() {
  const barra = $("#barra-empresa");
  const sel = $("#empresa-del-expediente");
  if (!barra || !sel) return;
  sel.innerHTML = "";
  if (MIRANDO_ANTIGUO) {
    // La del expediente que estás mirando, que puede que ya ni esté en tu
    // lista. Se enseña, pero desde aquí no se cambia.
    sel.appendChild(new Option(nombreEmpresa(CFG.empresa), ""));
    sel.disabled = true;
    barra.hidden = false;
    return;
  }
  sel.disabled = false;
  CFG.empresas.forEach(e => {
    // El tercer argumento marca la opcion como INICIAL, no solo como elegida.
    // Sin el, al vaciar el formulario -form.reset()- el desplegable se iba a
    // la primera empresa de la lista aunque firmara otra, y la pantalla dejaba
    // de decir lo mismo que los datos.
    const suya = e.id === CFG.empresa_activa;
    sel.appendChild(new Option(nombreEmpresa(e), e.id, suya, suya));
  });
  barra.hidden = CFG.empresas.length < 2;
}

function pintarPestanasEmpresa() {
  const caja = $("#pestanas-empresa");
  if (!caja) return;
  caja.innerHTML = "";
  if (MIRANDO_ANTIGUO) {
    caja.hidden = false;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "activa";
    b.disabled = true;
    b.textContent = nombreEmpresa(CFG.empresa) + " · la del expediente antiguo";
    caja.appendChild(b);
    return;
  }
  // Con una sola no hay nada que elegir: se ve el bloque y ya está.
  caja.hidden = CFG.empresas.length < 2;
  if (caja.hidden) return;
  CFG.empresas.forEach(e => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nombreEmpresa(e);
    if (e.id === CFG.empresa_predeterminada) {
      const marca = document.createElement("span");
      marca.className = "predeterminada";
      marca.textContent = "predeterminada";
      b.appendChild(marca);
    }
    b.className = e.id === CFG.empresa_activa ? "activa" : "";
    b.addEventListener("click", () => elegirEmpresa(e.id));
    caja.appendChild(b);
  });
}

/* El boton de hacerla predeterminada solo tiene sentido con mas de una empresa
   y cuando la que estas mirando no lo es ya. */
function pintarBotonPredeterminada() {
  const b = $("#btn-empresa-defecto");
  if (!b) return;
  b.hidden = MIRANDO_ANTIGUO || CFG.empresas.length < 2
    || CFG.empresa_activa === CFG.empresa_predeterminada;
}

const ETIQUETAS_EMPRESA = {
  razon_social: "Razón social", nif: "NIF de la empresa",
  categoria: "Categoría", num_registro: "Nº registro industrial",
  instalador_nombre: "Nombre del instalador", instalador_nif: "NIF del instalador",
  instalador_num_certificado: "Nº certificado de instalador",
  tipo_via: "Tipo de vía", nombre_via: "Nombre de la vía", numero: "Número",
  piso: "Piso", puerta: "Puerta", direccion_una_linea: "Dirección en una línea",
  municipio: "Municipio", provincia: "Provincia", cp: "Código postal",
  telefono: "Teléfono", email: "Correo electrónico", lugar_firma: "Lugar de firma",
};

function pintarConfigEmpresa() {
  pintarPestanasEmpresa();
  pintarBotonPredeterminada();
  EMPRESA_EN_PANTALLA = MIRANDO_ANTIGUO ? null : CFG.empresa_activa;
  const caja = $("#bloque-empresa");
  caja.innerHTML = "";
  Object.entries(ETIQUETAS_EMPRESA).forEach(([k, etiqueta]) => {
    const l = document.createElement("label");
    l.className = ["razon_social", "direccion_una_linea", "instalador_nombre"].includes(k)
      ? "c6" : "c3";
    l.innerHTML = `${etiqueta}<input data-empresa="${k}" value="${escapar(CFG.empresa[k])}">`;
    caja.appendChild(l);
  });
}


function avisar(donde, texto, cuanto = 5000) {
  const c = $(donde);
  if (!c) return;
  c.textContent = texto;
  setTimeout(() => { c.textContent = ""; }, cuanto);
}

$("#btn-volver-a-lo-mio").addEventListener("click", () => {
  aplicarConfiguracion(configuracionGuardada(), false);
  avisar("#aviso-config", "Vuelven tus datos de ahora.");
});

$("#btn-guardar-config").addEventListener("click", () => {
  if (MIRANDO_ANTIGUO) {
    avisar("#aviso-config", "Estás viendo un expediente antiguo: pulsa «Volver a "
      + "mis datos de ahora» antes de guardar, o pisarías tu empresa.", 8000);
    return;
  }
  recogerEmpresa();
  avisar("#aviso-config", guardarAjustes() === false ? "No se ha podido guardar." : "Guardado.");
  pintarPestanasEmpresa();
  pintarSelectorEmpresa();
  avisarFaltaEmpresa();
});

/* Añadir, duplicar y borrar. Duplicar es lo que más se usa: dos empresas del
   mismo instalador cambian en cuatro campos y el resto es idéntico. */
function anadirEmpresa(desde) {
  recogerEmpresa();
  const nueva = { ...empresaVacia(), ...(desde || {}), id: nuevoIdEmpresa() };
  if (desde) nueva.razon_social = (desde.razon_social || "") + " (copia)";
  CFG.empresas.push(nueva);
  CFG.empresa_activa = nueva.id;
  CFG.empresa = nueva;
  guardarAjustes();
  pintarConfigEmpresa();
  pintarSelectorEmpresa();
  avisarFaltaEmpresa();
}

$("#btn-anadir-empresa").addEventListener("click", () => {
  if (MIRANDO_ANTIGUO) return;
  anadirEmpresa(null);
  avisar("#aviso-config", "Empresa nueva. Rellena sus datos y guarda.");
});

$("#btn-duplicar-empresa").addEventListener("click", () => {
  if (MIRANDO_ANTIGUO) return;
  anadirEmpresa(empresaElegida());
  avisar("#aviso-config", "Copiada. Cambia lo que sea distinto y guarda.");
});

$("#btn-borrar-empresa").addEventListener("click", () => {
  if (MIRANDO_ANTIGUO) return;
  if (CFG.empresas.length < 2) {
    avisar("#aviso-config", "Esta es la única empresa que tienes: no se puede borrar.");
    return;
  }
  const suya = empresaElegida();
  if (!confirm(`¿Borrar «${nombreEmpresa(suya)}»? Los expedientes ya hechos no `
             + "se tocan: cada uno guarda con qué empresa se hizo.")) return;
  CFG.empresas = CFG.empresas.filter(e => e.id !== suya.id);
  CFG.empresa_activa = CFG.empresas[0].id;
  CFG.empresa = empresaElegida();
  guardarAjustes();
  pintarConfigEmpresa();
  pintarSelectorEmpresa();
  avisarFaltaEmpresa();
  avisar("#aviso-config", "Borrada.");
});

/* El selector de arriba del formulario cambia la empresa que firma. */
$("#empresa-del-expediente").addEventListener("change", e => {
  elegirEmpresa(e.target.value);
  avisar("#aviso-expediente", `Este expediente lo firma ${nombreEmpresa(CFG.empresa)}.`);
});

$("#btn-empresa-defecto").addEventListener("click", () => {
  hacerPredeterminada(CFG.empresa_activa);
  avisar("#aviso-config",
         `«${nombreEmpresa(CFG.empresa)}» firma a partir de ahora.`);
});

$("#btn-guardar-preset").addEventListener("click", () => {
  // Lo que el esquema de ahora deja en blanco no es un predeterminado: la
  // planta vacía de una unifamiliar no debe pasar a ser la de todos.
  const enBlanco = (reglaDe(form.elements.esquema.value) || {}).vaciar || [];
  CAMPOS_TECNICOS.forEach(k => {
    const c = form.elements[k];
    if (c && !enBlanco.includes(k)) CFG.tecnica[k] = c.value;
  });
  guardarAjustes();
  avisar("#aviso-preset", "Guardado como valores por defecto.");
});

/* ══════════════ ajustes por documento ══════════════ */

/* Una pestaña por impreso. Arriba, lo que la aplicación pone siempre, con su
   valor de fábrica -el de un punto de recarga corriente-. Abajo, cualquier
   otro campo del impreso, para no tener que tocar el programa cuando algún
   expediente pida algo distinto. */
const DOCS_CONFIG = [
  { id: "MTD.pdf", titulo: "MTD", fijos: "valores_fijos_mtd" },
  // El CIE no es un formulario con huecos: es una hoja de cálculo y se escribe
  // encima del impreso en blanco. La hoja que se enseña es esa, y sus «huecos»
  // son las celdas, que salen de cie_mapa.json.
  { id: "CIE", titulo: "CIE", fijos: "valores_fijos_cie", hoja: "CIE_base.pdf" },
  { id: "ANEXO_IVE.pdf", titulo: "Anexo IVE" },
  { id: "UNIFILAR.pdf", titulo: "Unifilar" },
  { id: "SOLICITUD.pdf", titulo: "Solicitud" },
  { id: "AUTORIZACION.pdf", titulo: "Autorización" },
  { id: "ANEXO_GARAJE.pdf", titulo: "Anexo garaje" },
];

const ETIQUETAS_FIJOS = {
  uso: "Uso", grado_electrificacion: "Grado de electrificación",
  uso_instalacion: "Uso de la instalación", memoria_por: "Memoria por",
  punto_conexion: "Punto de conexión", tipo_acometida: "Tipo de acometida",
  material_acometida: "Material de la acometida", cgp_tipo: "C.G.P. tipo",
  cgp_in_base: "C.G.P. In base", cgp_in_cartucho: "C.G.P. In cartucho",
  cgp_esquema: "C.G.P. esquema", lga_seccion: "L.G.A. sección",
  lga_material: "L.G.A. material", igm_nominal: "I.G.M. nominal",
  igm_poder_corte: "I.G.M. poder de corte",
  num_derivaciones: "Nº de derivaciones", modulo_tipo: "Módulo, tipo",
  modulo_situacion: "Módulo, situación", tierra_tipo: "Puesta a tierra, tipo",
  tierra_electrodos: "Tierra, electrodos",
  tierra_linea_enlace: "Tierra, línea de enlace",
  presupuesto_materiales: "Presupuesto, materiales (€)",
  presupuesto_mano_obra: "Presupuesto, mano de obra (€)",
  presupuesto_total: "Presupuesto, total (€)",
  num_suministros_monofasicos: "Nº de suministros monofásicos",
  emplazamiento: "Emplazamiento", ubicacion: "Ubicación",
  adjunta_esquema_unifilar: "Se adjunta: esquema unifilar",
  adjunta_planos_planta: "Se adjunta: planos de planta",
  adjunta_croquis_trazado: "Se adjunta: croquis del trazado",
  adjunta_otros: "Se adjunta: otros",
  actuacion: "Actuación", tipo_instalacion: "Tipo de instalación",
  aforo: "Aforo", superficie: "Superficie (m²)",
  pot_ampliada: "Potencia ampliada", pot_original: "Potencia original",
  esquema_distribucion: "Esquema de distribución",
  prot_sobretensiones: "Protección de sobretensiones",
  int_diferencial: "Interruptor diferencial", documentacion: "Documentación",
  rd1890: "Aplica el RD 1890/2008", itc_bt_51: "Aplica la ITC-BT-51",
  resistencia_tierra: "Resistencia de puesta a tierra (Ω)",
  resistencia_aislamiento: "Resistencia de aislamiento (MΩ)",
  otras_verificaciones: "Otras verificaciones",
};

const etiquetaFija = k => ETIQUETAS_FIJOS[k]
  || (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, " ");

let DOC_ACTIVO = DOCS_CONFIG[0].id;
let CAMPOS_IMPRESOS = null;

/* La lista de campos de cada impreso, con lo que pone escrito al lado. La
   genera herramientas/indice_campos.py y solo se carga si hace falta, que son
   120 KB y la mayoría de las veces no se abre esta pantalla. */
async function camposDelImpreso(archivo) {
  if (CAMPOS_IMPRESOS === null) {
    try {
      CAMPOS_IMPRESOS = await (await fetch("plantillas/campos.json?v=202612151706")).json();
    } catch (e) {
      CAMPOS_IMPRESOS = {};
    }
  }
  return CAMPOS_IMPRESOS[archivo] || [];
}

/* ── las celdas del CIE, como si fueran huecos ──────────────────────────

   cie_mapa.json guarda dónde se escribe cada celda -un punto y una alineación-,
   que es lo que necesita el motor. Para poder pincharla hace falta además un
   recuadro, y ese se reconstruye aquí: el nombre de la celda dice su columna, y
   de las celdas alineadas a la izquierda se saca dónde empieza cada columna de
   la hoja de cálculo. Lo que le toca a lo ancho llega hasta donde empieza la
   siguiente celda con algo, que es como se ve una celda combinada. */

let MAPA_CIE = null;
let REJILLA_CIE = null;

async function mapaCie() {
  if (MAPA_CIE === null) {
    try { MAPA_CIE = await (await fetch("plantillas/cie_mapa.json?v=202612151706")).json(); }
    catch (e) { MAPA_CIE = {}; }
  }
  return MAPA_CIE;
}

/* "H7" -> {col: 8, fila: 7}. La columna en número, para poder ordenar. */
function celdaPartida(celda) {
  const m = /^([A-Z]+)(\d+)$/.exec(celda);
  if (!m) return null;
  let col = 0;
  for (const c of m[1]) col = col * 26 + (c.charCodeAt(0) - 64);
  return { col, fila: Number(m[2]) };
}

/* Dónde empieza cada columna. Se mide en las celdas alineadas a la izquierda
   -su x es el borde de la columna más un pelo- y las que falten se reparten
   entre las conocidas. */
function columnasDelCie(posiciones) {
  const izquierda = new Map();
  for (const [celda, sitio] of Object.entries(posiciones)) {
    const c = celdaPartida(celda);
    if (!c || sitio.alineacion !== "izquierda") continue;
    const x = sitio.x - 1.5;
    if (!izquierda.has(c.col) || x < izquierda.get(c.col)) izquierda.set(c.col, x);
  }
  const sabidas = [...izquierda.keys()].sort((a, b) => a - b);
  if (!sabidas.length) return () => 0;
  const primera = sabidas[0], ultima = sabidas[sabidas.length - 1];
  const ancho = sabidas.length > 1
    ? (izquierda.get(ultima) - izquierda.get(primera)) / (ultima - primera) : 20;
  return col => {
    if (izquierda.has(col)) return izquierda.get(col);
    if (col < primera) return izquierda.get(primera) - (primera - col) * ancho;
    if (col > ultima) return izquierda.get(ultima) + (col - ultima) * ancho;
    let antes = primera, despues = ultima;
    for (const s of sabidas) { if (s < col) antes = s; else { despues = s; break; } }
    const t = (col - antes) / (despues - antes);
    return izquierda.get(antes) + t * (izquierda.get(despues) - izquierda.get(antes));
  };
}

/* La rejilla de la hoja: dónde empieza cada columna y qué alto tiene cada fila.
   Esto no cambia nunca, así que se calcula una vez. */
async function rejillaCie() {
  if (REJILLA_CIE) return REJILLA_CIE;
  const posiciones = (await mapaCie()).posiciones || {};
  const bordeDe = columnasDelCie(posiciones);
  const bases = [...new Set(Object.values(posiciones).map(s => s.linea_base))]
    .sort((a, b) => a - b);
  const alto = new Map();
  bases.forEach((b, i) => alto.set(b, (bases[i + 1] ?? b + 12) - b));
  const porFila = new Map();
  for (const [celda, sitio] of Object.entries(posiciones)) {
    const c = celdaPartida(celda);
    if (!c) continue;
    const fila = porFila.get(sitio.linea_base) || [];
    fila.push({ celda, col: c.col });
    porFila.set(sitio.linea_base, fila);
  }
  porFila.forEach(f => f.sort((a, b) => a.col - b.col));
  REJILLA_CIE = { posiciones, bordeDe, alto, porFila };
  return REJILLA_CIE;
}

/* Las celdas, con su recuadro.

   Lo ancho depende de lo que ponga dentro: una celda combinada -«INFRAESTRUCTURA
   DE RECARGA VEHÍCULO ELÉCTRICO» ocupa media fila- tiene que verse entera, y una
   vacía se queda del ancho de su columna. El tope es la siguiente celda que
   tenga algo escrito, que es donde de verdad se acaba el sitio. */
async function celdasComoHuecos(vista) {
  const { posiciones, bordeDe, alto, porFila } = await rejillaCie();
  const valor = celda => String((vista && vista.previo.mapa[celda]) ?? "");
  const fuera = [];
  for (const [celda, sitio] of Object.entries(posiciones)) {
    const c = celdaPartida(celda);
    if (!c) continue;
    const tam = sitio.tam || 7.41;
    const x0 = bordeDe(c.col);
    const ocupada = (porFila.get(sitio.linea_base) || [])
      .find(x => x.col > c.col && valor(x.celda).trim());
    const tope = ocupada ? bordeDe(ocupada.col) - 1 : x0 + 260;
    // Helvetica ocupa algo más de media letra de ancho por cada punto de tamaño
    const necesita = valor(celda).length * tam * 0.52 + 4;
    const x1 = Math.min(Math.max(bordeDe(c.col + 1), x0 + necesita, x0 + 9), tope);
    const h = Math.min(Math.max(alto.get(sitio.linea_base), tam * 1.2), tam * 2.2);
    fuera.push({
      n: celda, p: (sitio.pagina || 0) + 1, t: "texto", e: "",
      x: Math.round(x0 * 10) / 10,
      y: Math.round((sitio.linea_base + tam * 0.28 - h) * 10) / 10,
      w: Math.round((x1 - x0) * 10) / 10,
      h: Math.round(h * 10) / 10,
    });
  }
  fuera.sort((a, b) => a.y - b.y || a.x - b.x);
  return fuera;
}

function pintarPestanasDoc() {
  const caja = $("#pestanas-doc");
  if (!caja) return;
  caja.innerHTML = "";
  DOCS_CONFIG.forEach(d => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = d.titulo;
    b.className = d.id === DOC_ACTIVO ? "activa" : "";
    b.addEventListener("click", () => {
      guardarPanelDoc();          // no perder lo escrito al cambiar de pestaña
      DOC_ACTIVO = d.id;
      pintarPestanasDoc();
      pintarPanelDoc();
    });
    caja.appendChild(b);
  });
}

/* ══════════════ lo que se pone en cada documento ══════════════ */

/* La pantalla es el propio impreso. Cada hueco enseña **lo que va a salir
   escrito**, con el color de quién lo pone: el expediente, lo que tienes puesto
   por defecto, o lo que has cambiado tú. Pinchas encima y lo cambias ahí mismo.

   Antes esto estaba en tres sitios -una rejilla de valores, una lista de campos
   sueltos y la hoja- y ninguno de los tres enseñaba el resultado. Así era fácil
   acabar con dos opciones de la misma fila marcadas sin enterarte hasta abrir
   el PDF. */

/* Tamaño en puntos de cada página del impreso (lo escribe indice_campos.py). */
async function paginasDelImpreso(hoja) {
  await camposDelImpreso(hoja);
  return ((CAMPOS_IMPRESOS || {})._paginas || {})[hoja] || [];
}

let ZOOM_MAPA = 1;
const ZOOMS = [1, 1.5, 2];

const MAPAS_DOC = {
  "MTD.pdf": mapaMtd,
  CIE: celdasCie,
  "ANEXO_IVE.pdf": mapaAnexoIve,
  "UNIFILAR.pdf": mapaUnifilar,
  "SOLICITUD.pdf": mapaSolicitud,
  "AUTORIZACION.pdf": mapaAutorizacion,
  "ANEXO_GARAJE.pdf": mapaAnexoGaraje,
};

/* Arma el documento con una configuración cualquiera. Es el mismo camino que
   sigue generar: el mapa del impreso, las opciones excluyentes y encima lo
   tuyo. Si los datos del formulario todavía no dan para calcular, devuelve
   vacío en vez de romper: esto es una vista, no el expediente. */
function armarDoc(doc, cfg) {
  const hacer = MAPAS_DOC[doc.id];
  if (!hacer && doc.id !== "CIE") return { mapa: {}, casillas: {} };
  const datos = datosFormulario();
  let partes;
  try {
    const tec = valoresTecnicos(datos, cfg);
    const calc = calcular(datos, tec, cfg);
    // El CIE se monta al revés que los demás: lo que trae el impreso en blanco
    // va debajo -son rótulos dentro de celdas editables- y los datos mandan.
    if (doc.id === "CIE") {
      const celdas = { ...((MAPA_CIE || {}).valores_originales || {}),
                       ...celdasCie(datos, cfg, tec, calc) };
      partes = { mapa: { ...celdas, ...calculadasCie(datos, celdas) }, casillas: {} };
    } else {
      partes = hacer(datos, cfg, tec, calc);
    }
  } catch (e) {
    return { mapa: {}, casillas: {} };
  }
  aplicarOpciones(partes, cfg, doc.id);
  aplicarExtras(partes, (cfg.extras || {})[doc.id], cfg, doc.id);
  return partes;
}

/* Las tres celdas del CIE que salen de una fórmula y no de la configuración: el
   número del certificado y el resultado de comprobar el CUPS. Se enseñan para
   que la hoja diga la verdad, y de paso para que al pincharlas avise de que las
   pone la aplicación: escribir ahí un número de certificado fijo dejaría todos
   los expedientes con el mismo.

   El número se saca una vez por sesión. Es distinto en cada expediente -por eso
   no se guarda-, pero repintar la pantalla no tiene por qué cambiarlo.

   La tercera es el COMPLETADO de arriba, que es lo que mira la EICI: si sale
   «CIE INCOMPLETO» el certificado no les vale, así que aquí se ve igual que en
   el documento y con los datos que haya ahora en el formulario. */
let IDENT_MUESTRA = null;

function calculadasCie(datos, celdas) {
  if (!IDENT_MUESTRA) IDENT_MUESTRA = identificador();
  const mapa = MAPA_CIE || {};
  const fuera = { R6: IDENT_MUESTRA, M19: validarCups(datos.cups).texto };
  if (mapa.controles) fuera.R4 = estado(mapa, celdas).texto;
  return fuera;
}

/* Qué hueco ocupa cada valor predefinido.

   En vez de llevar una lista a mano -que se queda vieja en cuanto alguien toca
   el mapa del impreso- se le pregunta al motor: se pone una marca imposible en
   cada valor, se arma el documento y se mira en qué hueco ha salido. Con las
   casillas no vale una marca, así que se apagan y se mira cuál cambia. */
const MARCA = "⁣";

function huecosDeLosFijos(doc) {
  if (!doc.fijos || !MAPAS_DOC[doc.id]) return {};
  const base = CFG[doc.fijos] || {};
  const grupos = (CFG.opciones_excluyentes || {})[doc.id] || {};
  const fuera = {};
  for (const clave of Object.keys(base)) {
    if (grupos[clave]) continue;             // esos se ven en su fila entera
    if (typeof base[clave] === "boolean") {
      const si = armarDoc(doc, { ...CFG, [doc.fijos]: { ...base, [clave]: true } });
      const no = armarDoc(doc, { ...CFG, [doc.fijos]: { ...base, [clave]: false } });
      Object.keys(si.casillas).forEach(k => {
        if (si.casillas[k] !== no.casillas[k]) fuera[k] = clave;
      });
      continue;
    }
    const marca = MARCA + clave;
    const { mapa } = armarDoc(doc, { ...CFG, [doc.fijos]: { ...base, [clave]: marca } });
    Object.entries(mapa).forEach(([campo, v]) => {
      if (String(v ?? "").includes(marca)) fuera[campo] = clave;
    });
  }
  return fuera;
}

/* Todo lo que hace falta para pintar la hoja, junto. */
function vistaDelDoc(doc) {
  const grupos = (CFG.opciones_excluyentes || {})[doc.id] || {};
  const deGrupo = {};
  Object.entries(grupos).forEach(([clave, g]) => {
    Object.entries(g.opciones || {}).forEach(([nombre, campo]) => {
      deGrupo[campo] = { clave, grupo: g, nombre };
    });
  });
  return {
    previo: armarDoc(doc, CFG),
    deFijo: huecosDeLosFijos(doc),
    deGrupo,
    mios: (CFG.extras || {})[doc.id] || {},
  };
}

function valorDeHueco(c, vista) {
  const { mapa, casillas } = vista.previo;
  return casillas[c.n] !== undefined ? casillas[c.n] : mapa[c.n];
}

/* Quién pone lo que hay en este hueco. El orden importa: lo tuyo va por encima
   de lo predefinido, y lo predefinido por encima de lo que trae el expediente. */
function origenDeHueco(c, vista) {
  if (vista.mios[c.n] !== undefined) return "mio";
  if (vista.deGrupo[c.n] || vista.deFijo[c.n]) return "fijo";
  const v = valorDeHueco(c, vista);
  return v === undefined || v === "" || v === false ? "" : "app";
}

function textoHueco(valor) {
  if (valor === undefined || valor === null) return "";
  if (valor === true) return "✓";
  if (valor === false) return "";
  return String(valor);
}

function tituloHueco(c, vista) {
  const partes = [];
  const g = vista.deGrupo[c.n];
  const clave = vista.deFijo[c.n];
  if (g) partes.push(g.grupo.etiqueta + ": " + g.nombre);
  else if (clave) partes.push(etiquetaFija(clave));
  else if (c.e) partes.push(c.e);
  partes.push(c.n + " · pág. " + c.p + (c.t === "casilla" ? " · casilla" : ""));
  const v = textoHueco(valorDeHueco(c, vista));
  if (v !== "") partes.push("Saldrá: " + v);
  partes.push({
    mio: "Lo has cambiado tú",
    fijo: "Viene puesto por defecto. Pincha para cambiarlo",
    app: "Lo pone el expediente de cada cliente",
  }[origenDeHueco(c, vista)] || "Vacío. Pincha y escribe");
  return partes.join("\n");
}

/* Con qué texto se busca un hueco: lo que pone al lado en el impreso, su
   nombre, el nombre de lo que va dentro y lo que va a salir escrito. */
function buscableDelHueco(c, vista) {
  const g = vista.deGrupo[c.n];
  const clave = vista.deFijo[c.n];
  return [c.e, c.n, g && g.grupo.etiqueta, g && g.nombre,
          clave && etiquetaFija(clave), textoHueco(valorDeHueco(c, vista))]
    .filter(Boolean).join(" ").toLowerCase();
}

async function pintarPanelDoc() {
  const caja = $("#panel-doc");
  if (!caja) return;
  const doc = DOCS_CONFIG.find(d => d.id === DOC_ACTIVO) || DOCS_CONFIG[0];
  caja.innerHTML = "";

  // El CIE no es un PDF con huecos, sino una hoja de cálculo con celdas: no
  // hay hoja que enseñar, así que se queda con su rejilla.
  // Cada hueco se guarda en su ventanita, así que el botón de abajo sobra.
  const boton = $("#btn-guardar-doc");
  if (boton) boton.hidden = true;

  // El CIE necesita tener armada la hoja antes de medir sus celdas: lo ancho de
  // cada una depende de lo que ponga dentro.
  if (doc.id === "CIE") await mapaCie();
  const vista = vistaDelDoc(doc);
  const campos = doc.id === "CIE"
    ? await celdasComoHuecos(vista)
    : await camposDelImpreso(doc.id);
  caja.appendChild(await mapaVisual(doc, campos, vista));
}

/* La hoja de cada página con un botón encima de cada hueco. Las posiciones
   vienen en puntos del PDF y se pasan a porcentaje, así la hoja puede
   ampliarse o encogerse sin recalcular nada. */
async function mapaVisual(doc, campos, vista) {
  const raiz = document.createElement("div");
  raiz.className = "mapa-impreso";
  const hoja = doc.hoja || doc.id;
  const paginas = await paginasDelImpreso(hoja);
  const base = hoja.replace(/\.pdf$/i, "");
  if (!paginas.length || !campos.some(c => c.w)) {
    raiz.innerHTML = '<p class="sin-mapa">No tengo la hoja de este impreso. '
      + "Ejecuta <code>python herramientas/indice_campos.py</code> y vuelve a publicar.</p>";
    return raiz;
  }

  raiz.innerHTML = '<p class="ayuda">Esto es lo que va a decir el documento con '
    + "lo que hay ahora en el formulario. Pincha cualquier hueco para cambiarlo "
    + "y dejarlo puesto para los siguientes.</p>"
    + '<div class="barra-mapa">'
    + '<input id="hueco-buscar" placeholder="Buscar: «tierra», «presupuesto», «Texto41»…">'
    + '<span id="hueco-cuenta" class="pista"></span>'
    + '<div class="zoom">' + ZOOMS.map(z => '<button type="button" data-zoom="' + z + '"'
      + (z === ZOOM_MAPA ? ' class="activa"' : "") + ">" + Math.round(z * 100) + " %</button>").join("")
    + "</div></div>"
    + '<div class="leyenda-huecos"><span class="l-app">Lo pone el expediente</span>'
    + '<span class="l-fijo">Predeterminado</span>'
    + '<span class="l-mio">Lo has cambiado tú</span>'
    + "<span>Vacío: pincha y escribe</span></div>";

  const contenedor = document.createElement("div");
  contenedor.className = "paginas-impreso";
  paginas.forEach(([anchoPt, altoPt], i) => {
    const num = i + 1;
    const pag = document.createElement("div");
    pag.className = "pagina-impreso";
    pag.dataset.pagina = String(num);
    pag.style.width = Math.round(ZOOM_MAPA * 100) + "%";
    pag.innerHTML = '<span class="num-pagina">Página ' + num + "</span>"
      + '<img src="plantillas/img/' + escapar(base) + "-" + num + '.png" alt="Página ' + num
      + " de " + escapar(doc.titulo) + '" loading="lazy" draggable="false">';
    campos.filter(c => c.p === num && c.w).forEach(c => {
      const b = document.createElement("button");
      b.type = "button";
      const origen = origenDeHueco(c, vista);
      b.className = "hueco" + (origen ? " " + origen : "");
      b.dataset.hueco = c.n;
      b.style.left = (c.x / anchoPt * 100).toFixed(3) + "%";
      b.style.top = (c.y / altoPt * 100).toFixed(3) + "%";
      b.style.width = (c.w / anchoPt * 100).toFixed(3) + "%";
      b.style.height = (c.h / altoPt * 100).toFixed(3) + "%";
      b.title = tituloHueco(c, vista);
      b.textContent = textoHueco(valorDeHueco(c, vista));
      b.addEventListener("click", e => { e.stopPropagation(); abrirHueco(doc, c, vista, pag, b); });
      pag.appendChild(b);
    });
    contenedor.appendChild(pag);
  });
  raiz.appendChild(contenedor);

  raiz.querySelectorAll("[data-zoom]").forEach(b => b.addEventListener("click", () => {
    ZOOM_MAPA = Number(b.dataset.zoom);
    raiz.querySelectorAll("[data-zoom]").forEach(x => x.classList.toggle("activa", x === b));
    contenedor.querySelectorAll(".pagina-impreso").forEach(p => { p.style.width = Math.round(ZOOM_MAPA * 100) + "%"; });
  }));

  // buscador: resalta los huecos que encajan y lleva al primero
  const buscar = raiz.querySelector("#hueco-buscar");
  const cuenta = raiz.querySelector("#hueco-cuenta");
  const porNombre = {};
  campos.forEach(c => { porNombre[c.n] = c; });
  buscar.addEventListener("input", () => {
    const q = buscar.value.trim().toLowerCase();
    let primero = null, n = 0;
    contenedor.querySelectorAll(".hueco").forEach(b => {
      const c = porNombre[b.dataset.hueco];
      const encaja = q && c && buscableDelHueco(c, vista).includes(q);
      b.classList.toggle("coincide", !!encaja);
      if (encaja) { n++; if (!primero) primero = b; }
    });
    cuenta.textContent = q ? (n ? n + (n === 1 ? " hueco" : " huecos") : "Ninguno") : "";
    if (primero) primero.scrollIntoView({ block: "center", behavior: "smooth" });
  });

  contenedor.addEventListener("click", cerrarHueco);
  return raiz;
}

function cerrarHueco() {
  $$(".popover-hueco").forEach(p => p.remove());
  $$(".hueco.abierto").forEach(b => b.classList.remove("abierto"));
}

/* La ventanita de un hueco. Tiene tres caras, según lo que haya debajo:

   - una fila de opciones excluyentes -Picas / Placas / Mallas-: sale la fila
     entera y solo se puede elegir una;
   - un valor de los que la aplicación pone siempre: sale con su nombre de
     verdad y se cambia ahí, en vez de añadir otro encima;
   - cualquier otro hueco: texto libre o casilla.

   En los tres casos se guarda como predeterminado, que es para lo que se viene
   a esta pantalla. */
function abrirHueco(doc, c, vista, pag, boton) {
  cerrarHueco();
  boton.classList.add("abierto");
  const g = vista.deGrupo[c.n];
  const clave = vista.deFijo[c.n];
  const pop = document.createElement("div");
  pop.className = "popover-hueco";

  const botones = '<div class="botones">'
    + '<button type="button" class="principal" id="hueco-guardar">Guardar como predeterminado</button>'
    + '<button type="button" class="secundario" id="hueco-cerrar">Cerrar</button>';
  const cabecera = '<p class="titulo">'
    + escapar(g ? g.grupo.etiqueta : (clave ? etiquetaFija(clave) : (c.e || "Hueco libre")))
    + '</p><p class="nombre">' + escapar(c.n) + " · pág. " + c.p + "</p>";

  if (g) {
    pop.innerHTML = cabecera
      + '<p class="ayuda">Solo puede ir marcada una. Al elegir, las demás de esta '
      + "fila se quedan vacías.</p>"
      + Object.keys(g.grupo.opciones).map(nombre =>
        '<label class="casilla"><input type="radio" name="opcion-hueco" value="'
        + escapar(nombre) + '"'
        + (nombre === String(CFG[doc.fijos][g.clave] || "") ? " checked" : "") + "> "
        + escapar(nombre) + "</label>").join("")
      + botones + "</div>";
  } else if (clave) {
    const valor = CFG[doc.fijos][clave];
    pop.innerHTML = cabecera
      + '<p class="ayuda">Esto se pone igual en todos los expedientes.</p>'
      + (typeof valor === "boolean"
        ? '<label class="casilla"><input type="checkbox" id="hueco-valor"'
          + (valor ? " checked" : "") + "> marcada</label>"
        : '<input type="text" id="hueco-valor" value="' + escapar(valor) + '">')
      + botones + "</div>";
  } else {
    const mio = vista.mios[c.n];
    const casilla = c.t === "casilla" || typeof mio === "boolean";
    const saldra = valorDeHueco(c, vista);
    pop.innerHTML = cabecera
      + (origenDeHueco(c, vista) === "app"
        ? '<p class="aviso-app">Este hueco lo rellena la aplicación con los datos de '
          + "cada expediente. Ahora pondría <strong>" + escapar(textoHueco(saldra))
          + "</strong>. Si escribes algo aquí, lo sustituirá en todos.</p>" : "")
      + (casilla
        ? '<label class="casilla"><input type="checkbox" id="hueco-valor"'
          + (mio === true || (mio === undefined && saldra === true) ? " checked" : "")
          + "> marcada</label>"
        : '<input type="text" id="hueco-valor" placeholder="Lo que debe poner" value="'
          + escapar(mio === undefined ? "" : String(mio)) + '">')
      + botones
      + (mio !== undefined
        ? '<button type="button" class="secundario quitar" id="hueco-quitar">Quitar lo mío</button>'
        : "")
      + "</div>";
  }

  const izquierda = Math.max(0, Math.min(boton.offsetLeft, pag.clientWidth - 310));
  pop.style.left = izquierda + "px";
  pop.style.top = (boton.offsetTop + boton.offsetHeight + 4) + "px";
  pop.addEventListener("click", e => e.stopPropagation());
  pag.appendChild(pop);

  const guardar = () => {
    if (g) {
      const elegida = pop.querySelector("input[name=opcion-hueco]:checked");
      if (!elegida) { avisar("#aviso-doc", "Elige una."); return; }
      CFG[doc.fijos][g.clave] = elegida.value;
      // Si alguna de esta fila estaba puesta a mano, sobra: la fila la manda
      // el predeterminado, y dos fuentes para lo mismo es justo lo que hacía
      // salir dos marcadas.
      const mios = (CFG.extras || (CFG.extras = {}))[doc.id] || {};
      Object.values(g.grupo.opciones).forEach(campo => { delete mios[campo]; });
    } else if (clave) {
      const campo = pop.querySelector("#hueco-valor");
      CFG[doc.fijos][clave] = campo.type === "checkbox" ? campo.checked : campo.value.trim();
    } else {
      const mios = (CFG.extras || (CFG.extras = {}))[doc.id] || (CFG.extras[doc.id] = {});
      const campo = pop.querySelector("#hueco-valor");
      if (campo.type === "checkbox") mios[c.n] = campo.checked;
      else {
        const texto = campo.value.trim();
        if (texto === "") delete mios[c.n]; else mios[c.n] = texto;
      }
    }
    guardarAjustes();
    repintarPanelDoc();
    avisar("#aviso-doc", "Guardado. Sale así en todos los expedientes.");
  };

  pop.querySelector("#hueco-guardar").addEventListener("click", guardar);
  pop.querySelector("#hueco-cerrar").addEventListener("click", cerrarHueco);
  const quitar = pop.querySelector("#hueco-quitar");
  if (quitar) quitar.addEventListener("click", () => {
    delete ((CFG.extras || {})[doc.id] || {})[c.n];
    guardarAjustes();
    repintarPanelDoc();
    avisar("#aviso-doc", "Quitado. Vuelve a salir lo de siempre.");
  });
  const entrada = pop.querySelector("#hueco-valor") || pop.querySelector("input");
  if (entrada) {
    entrada.focus();
    entrada.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); guardar(); }
      if (e.key === "Escape") cerrarHueco();
    });
  }
  pop.scrollIntoView({ block: "nearest" });
}

/* Vuelve a pintar el panel sin perder el sitio por el que ibas en la hoja. */
async function repintarPanelDoc() {
  const lista = $(".paginas-impreso");
  const desplazamiento = lista ? lista.scrollTop : 0;
  const ventana = window.scrollY;
  await pintarPanelDoc();
  const nueva = $(".paginas-impreso");
  if (nueva) nueva.scrollTop = desplazamiento;
  window.scrollTo(0, ventana);
}

/* Ya no queda nada suelto que recoger: cada hueco se guarda al pulsar Guardar
   en su ventanita. Se conserva porque las pestañas la llaman al cambiar. */
function guardarPanelDoc() {}


$("#btn-guardar-doc").addEventListener("click", () => {
  guardarPanelDoc();
  avisar("#aviso-doc",
    guardarAjustes() === false ? "No se ha podido guardar." : "Guardado.");
});

/* ══════════════ copia de seguridad ══════════════ */

$("#btn-exportar").addEventListener("click", () => {
  const copia = {
    version: 3,
    empresas: CFG.empresas,
    empresa_activa: CFG.empresa_activa,
    empresa_predeterminada: CFG.empresa_predeterminada,
    tecnica: CFG.tecnica,
    codigos_postales: CFG.codigos_postales,
    valores_fijos_mtd: CFG.valores_fijos_mtd,
    valores_fijos_cie: CFG.valores_fijos_cie,
    extras: CFG.extras,
    expedientes: leer(CLAVE_EXPEDIENTES, []),
  };
  descargar("boletines-irve-copia.json",
    new TextEncoder().encode(JSON.stringify(copia, null, 2)), "application/json");
});

$("#btn-importar").addEventListener("click", () => $("#fichero-importar").click());
$("#fichero-importar").addEventListener("change", async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const c = JSON.parse(await f.text());
    if (typeof c !== "object" || c === null) throw new Error("no es una copia");
    // Se comprueba antes de tocar nada: si el historial viene mal, no quiero
    // haber sustituido ya los datos de la empresa.
    if (c.expedientes !== undefined) {
      if (!Array.isArray(c.expedientes)) throw new Error("el historial está mal");
      if (c.expedientes.some(x => !x || typeof x.carpeta !== "string")) {
        throw new Error("hay expedientes sin nombre");
      }
    }
    // Las copias de antes traían una sola empresa, sin lista.
    if (Array.isArray(c.empresas) ? c.empresas.length : c.empresa) {
      prepararEmpresas({ empresas: c.empresas, empresa_activa: c.empresa_activa,
                         empresa_predeterminada: c.empresa_predeterminada,
                         empresa: c.empresa });
    }
    if (c.tecnica) CFG.tecnica = { ...CFG.tecnica, ...c.tecnica };
    if (c.valores_fijos_mtd)
      CFG.valores_fijos_mtd = { ...CFG.valores_fijos_mtd, ...c.valores_fijos_mtd };
    if (c.valores_fijos_cie)
      CFG.valores_fijos_cie = { ...CFG.valores_fijos_cie, ...c.valores_fijos_cie };
    if (c.extras) CFG.extras = { ...CFG.extras, ...c.extras };
    if (c.codigos_postales) CFG.codigos_postales = { ...CFG.codigos_postales, ...c.codigos_postales };
    if (Array.isArray(c.expedientes)) escribir(CLAVE_EXPEDIENTES, c.expedientes);
    guardarAjustes();
    pintarConfigEmpresa(); pintarSelectorEmpresa();
    pintarPestanasDoc(); pintarPanelDoc();
    pintarLocalidades();
    pintarExpedientes(); aplicarValoresTecnicos(CFG.tecnica); recalcular();
    avisar("#aviso-copia", "Copia restaurada.");
    avisarFaltaEmpresa();
  } catch (err) {
    avisar("#aviso-copia", "Ese archivo no vale: " + String(err).slice(0, 60));
  }
  e.target.value = "";
});
