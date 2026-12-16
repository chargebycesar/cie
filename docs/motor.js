/* Motor de generación de boletines IRVE · Comunidad de Madrid
 *
 * Portado de nucleo.py. No toca el DOM: recibe los datos y las plantillas y
 * devuelve los PDF ya rellenos, así que sirve igual en el navegador que en
 * Node para las pruebas.
 */

import { t, coma, punto, mayus, sinAcentos, limpiarParaPdf } from "./util.js?v=202612162256";
import { rellenarPdf } from "./relleno.js?v=202612162256";
import { generarCie } from "./cie.js?v=202612162256";

export const MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO",
  "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];

const LETRAS_DNI = "TRWAGMYFPDXBNJZSQVHLCKE";
const LETRAS_CIF = "ABCDEFGHJKLMNPQRSUVW";
const LETRAS_CUPS = "TRWAGMYFPDXBNJZSQVHLCKE";

/* ══════════════ utilidades ══════════════ */

export function nombreCarpeta(datos) {
  const partes = [datos.titular_apellido1, datos.titular_apellido2, datos.titular_nombre]
    .map(t).filter(Boolean).join(" ") || "SIN NOMBRE";
  const base = sinAcentos(partes).toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, "").trim().replace(/\s+/g, "_");
  return `${base}_${t(datos.fecha) || new Date().toISOString().slice(0, 10)}`;
}

/* El nombre del cliente tal como se lee: primero el nombre y luego los dos
   apellidos. Va así en todo lo que lleva el nombre de una pieza -el esquema,
   la autorización, el anexo del garaje-. Al revés, "APELLIDOS NOMBRE", solo en
   el nombre de la carpeta, que así se ordenan por apellido. */
export function nombreDelTitular(datos) {
  return [datos.titular_nombre, datos.titular_apellido1, datos.titular_apellido2]
    .map(t).filter(Boolean).join(" ");
}

/* ══════════════ cuando el titular es una empresa ══════════════

   Una empresa no tiene apellidos -su nombre es la razón social- y no firma
   sola: firma su representante legal. El CIE le reserva una línea debajo de la
   dirección del titular, «Representante (si procede)», y la solicitud un
   apartado entero, el 2, «obligatorio si el titular no es persona física».

   Quién es empresa lo dice el NIF, que es lo fiable: un CIF empieza por letra
   y estas son las de persona jurídica. Las K, L y M se quedan fuera a
   propósito: son de persona física -menores, residentes fuera y extranjeros
   sin NIE-. */
const LETRAS_EMPRESA = "ABCDEFGHJNPQRSUVW";

/* Y mientras el NIF no esté escrito, lo delata el nombre: la forma de
   sociedad al final, o el tipo de entidad en cualquier parte. */
const FORMA_SOCIETARIA =
  /(^|[\s,.])(S\.?A\.?U?|S\.?L\.?U?|S\.?L\.?N\.?E|S\.?L\.?L|S\.?C\.?P|S\.?COOP|C\.?B|A\.?I\.?E|U\.?T\.?E)\.?$/i;
const ENTIDAD =
  /\b(COMUNIDAD DE (PROPIETARIOS|VECINOS)|AYUNTAMIENTO|ASOCIACI[OÓ]N|FUNDACI[OÓ]N|COOPERATIVA)\b/i;

export function esEmpresa(datos) {
  const nif = t(datos.titular_nif).replace(/[\s.-]/g, "").toUpperCase();
  // un DNI o un NIE zanjan la cuestión: es una persona
  if (/^\d{8}[A-Z]$/.test(nif) || /^[XYZ]\d{7}[A-Z]$/.test(nif)) return false;
  if (/^[A-Z]\d{7}[0-9A-Z]$/.test(nif)) return LETRAS_EMPRESA.includes(nif[0]);
  const nombre = t(datos.titular_nombre);
  return FORMA_SOCIETARIA.test(nombre) || ENTIDAD.test(nombre);
}

export function nombreDelRepresentante(datos) {
  return [datos.repre_nombre, datos.repre_apellido1, datos.repre_apellido2]
    .map(t).filter(Boolean).join(" ");
}

/* Quién firma los dos documentos que firma el cliente -la autorización al
   instalador y la declaración del garaje-: el titular si es una persona y, si
   es una empresa, su representante. Solo su nombre y su NIF: el impreso ya
   dice de suyo «como titular/representante de la instalación», y lleva escrito
   «o representante del titular en caso de persona jurídica». */
export function quienFirma(datos) {
  if (!esEmpresa(datos)) {
    return { nombre: nombreDelTitular(datos), nif: t(datos.titular_nif) };
  }
  return {
    nombre: nombreDelRepresentante(datos),
    nif: t(datos.repre_nif) || t(datos.titular_nif),
  };
}

export function direccionUnaLinea(pre, datos) {
  return ["_tipo_via", "_nombre_via", "_numero", "_bloque", "_escalera", "_piso", "_puerta"]
    .map(s => t(datos[pre + s])).filter(Boolean).join(" ");
}

/* Solo la calle y el número. El garaje es el edificio, no un piso: en el anexo
   de la inspección periódica no van ni el portal, ni la escalera, ni el piso ni
   la puerta, que son de la vivienda del cliente. */
export function direccionDelEdificio(pre, datos) {
  return ["_tipo_via", "_nombre_via", "_numero"]
    .map(s => t(datos[pre + s])).filter(Boolean).join(" ");
}

export function textoPlaza(datos) {
  const piezas = [];
  if (t(datos.plaza_numero)) piezas.push(`PLAZA ${t(datos.plaza_numero)}`);
  if (t(datos.plaza_planta)) piezas.push(`PLANTA ${t(datos.plaza_planta)}`);
  return piezas.join(", ");
}

export function emplazamientoConPlaza(datos) {
  const base = direccionUnaLinea("empl", datos);
  const plaza = textoPlaza(datos);
  if (base && plaza) return `${base} · ${plaza}`;
  return base || plaza;
}

export function partesFecha(iso) {
  let d = new Date();
  if (iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso).trim());
    if (m) d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  return {
    dia: String(d.getDate()),
    mes: MESES[d.getMonth()],
    anio: String(d.getFullYear()),
    fecha: d,
    corta: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`,
  };
}

/* ══════════════ comprobaciones ══════════════ */

export function validarNif(nif) {
  const c = t(nif).replace(/[\s.-]/g, "").toUpperCase();
  if (!c) return null;
  if (/^\d{8}[A-Z]$/.test(c)) return c[8] === LETRAS_DNI[Number(c.slice(0, 8)) % 23];
  if (/^[XYZ]\d{7}[A-Z]$/.test(c)) {
    const n = String("XYZ".indexOf(c[0])) + c.slice(1, 8);
    return c[8] === LETRAS_DNI[Number(n) % 23];
  }
  if (/^[A-Z]\d{7}[0-9A-Z]$/.test(c) && LETRAS_CIF.includes(c[0])) {
    let pares = 0, impares = 0;
    for (const i of [2, 4, 6]) pares += Number(c[i]);
    for (const i of [1, 3, 5, 7]) {
      const d = Number(c[i]) * 2;
      impares += Math.floor(d / 10) + (d % 10);
    }
    const resto = (10 - ((pares + impares) % 10)) % 10;
    return c[8] === String(resto) || c[8] === "JABCDEFGHI"[resto];
  }
  return false;
}

export function validarCups(cups) {
  const c = t(cups).replace(/\s/g, "").toUpperCase();
  if (!c) return { valido: null, texto: "" };
  if (!/^ES\d{16}[A-Z]{2}[A-Z0-9]?$/.test(c)) {
    return { valido: false, texto: "ERROR: CUPS NO VÁLIDO" };
  }
  // 16 cifras se pasan del entero seguro de JavaScript: hay que usar BigInt
  const resto = Number(BigInt(c.slice(2, 18)) % 529n);
  const esperado = LETRAS_CUPS[Math.floor(resto / 23)] + LETRAS_CUPS[resto % 23];
  if (esperado !== c.slice(18, 20)) return { valido: false, texto: "ERROR: CUPS NO VÁLIDO" };
  return { valido: true, texto: "CUPS CORRECTO" };
}

export function distribuidoraPorCups(cups, cfg) {
  const m = /^ES(\d{4})/.exec(t(cups).replace(/\s/g, "").toUpperCase());
  return m ? (cfg.distribuidoras[m[1]] || "") : "";
}

/* ══════════════ datos técnicos y cálculos ══════════════ */

export function valoresTecnicos(datos, cfg) {
  const tec = { ...cfg.tecnica };
  for (const k of Object.keys(tec)) {
    if (datos[k] !== undefined && datos[k] !== null && datos[k] !== "") tec[k] = t(datos[k]);
  }
  const cable = (cfg.tipos_cable || {})[tec.tipo_cable] || {};
  tec.aislamiento = cable.aislamiento || "0.45/0.75";
  tec.aislamiento_circuito = tec.aislamiento;

  const fases = tec.fases || "2";
  tec.iga_fases = fases;
  tec.dif_fases = fases;
  tec.conductores_x_seccion = `${fases}X${tec.seccion}`;
  tec.iga_texto = `${fases}X${tec.iga_intensidad}`;
  tec.cable_texto = `${cable.texto || "CONDUCTORES"}, ${fases}*${tec.seccion}mm2`;
  tec.aislamiento_texto = cable.aislamiento_texto || `${tec.aislamiento} kV`;
  // En el unifilar se cuentan también el neutro y la tierra
  tec.conductores_unifilar = String(Number(fases) + 1);
  return tec;
}

export function calcular(datos, tec, cfg) {
  const avisos = [];
  // OJO: Number("") vale 0, asi que hay que descartar la cadena vacia antes,
  // o una tension sin rellenar daria una intensidad infinita.
  const num = (v, x) => {
    const s = String(v ?? "").trim().replace(",", ".");
    if (!s) return x;
    const n = Number(s);
    return Number.isFinite(n) ? n : x;
  };
  const pKw = num(datos.potencia, 7.36);
  const v = num(datos.tension, 230);
  const longitud = num(datos.longitud, 0);
  const seccion = num(tec.seccion, 6);

  const material = t(tec.material).toUpperCase();
  const gamma = Number(material.startsWith("AL")
    ? cfg.calculo.conductividad_al : cfg.calculo.conductividad_cu);
  const trifasico = t(datos.tipo_suministro).toLowerCase().startsWith("tri");
  const w = pKw * 1000;

  const intensidad = v > 0 ? (trifasico ? w / (v * Math.sqrt(3)) : w / v) : 0;
  const caidaV = (longitud > 0 && seccion > 0 && v > 0)
    ? (trifasico ? 1 : 2) * longitud * w / (gamma * v * seccion) : 0;
  const caidaPct = v ? caidaV / v * 100 : 0;
  const limite = Number(cfg.calculo.caida_maxima_porcentaje);

  if (caidaPct > limite) {
    avisos.push(`La caída de tensión calculada es ${caidaPct.toFixed(2)} %, por encima `
      + `del ${limite} % que admite la ITC-BT-52. Sube la sección o acorta la línea.`);
  }
  if (longitud <= 0) {
    avisos.push("No has indicado la longitud de la línea, así que la caída de tensión "
      + "sale 0 y los campos de longitud quedan vacíos.");
  }

  // Con protección de cabecera la línea cuelga de dos magnetotérmicos, el del
  // cuadro general de la vivienda y el del subcuadro, y manda el más pequeño:
  // con 32 A delante de 40 A lo admisible son 7,36 kW, no 9,2.
  let iProteccion = num(tec.iga_intensidad, 32);
  const cabecera = proteccionCabecera(datos, tec, cfg);
  if (cabecera) iProteccion = Math.min(iProteccion, num(cabecera.magneto, iProteccion));
  const potMaxAdm = (trifasico ? Math.sqrt(3) * v * iProteccion : v * iProteccion) / 1000;

  return {
    avisos, potencia_kw: pKw, tension: v, longitud, seccion, gamma, trifasico,
    intensidad, caida_v: caidaV, caida_pct: caidaPct,
    caida_max_v: v * limite / 100,
    intensidad_proteccion: iProteccion,
    pot_max_admisible: potMaxAdm,
  };
}

/* ══════════════ memoria descriptiva ══════════════ */

const RENGLONES_MEMORIA = 23;
const ANCHO_MEMORIA = 74;
/* Renglón de la «Información adicional» del CIE (celda A28, centrada, negrita
   de 7,41 puntos): caben unos 100 caracteres de margen a margen. */
const ANCHO_INFO = 90;
/* Y de alto caben cuatro renglones con esa letra. Si salen más, los dos
   primeros se juntan en uno cuando caben; lo que aún sobre lo resuelve el
   dibujo encogiendo la letra (`alto` de la celda en cie_mapa.json). */
const RENGLONES_INFO = 4;
const ANCHO_INFO_JUNTO = 100;     // de margen a margen

function partir(texto, ancho) {
  const palabras = String(texto).split(/\s+/).filter(Boolean);
  const lineas = [];
  let actual = "";
  for (let p of palabras) {
    // una palabra sola mas larga que el renglon se corta, o se saldria del papel
    while (p.length > ancho) {
      if (actual) { lineas.push(actual); actual = ""; }
      lineas.push(p.slice(0, ancho));
      p = p.slice(ancho);
    }
    if (!actual) actual = p;
    else if ((actual + " " + p).length <= ancho) actual += " " + p;
    else { lineas.push(actual); actual = p; }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/* Lo que se añade al cuadro además del general y el diferencial.

   Un cuadro de verdad suele llevar el DPN que protege la línea del cargador y,
   a veces, otro DPN con su base schuko para enchufar cualquier cosa. Son dos
   cosas distintas y se dibujan distinto:

   - El DPN o el magnetotérmico de la línea del cargador van **en serie**, en la
     misma vertical, porque toda la corriente del cargador pasa por ellos.
   - El DPN con base schuko va **en derivación**: del diferencial salen dos
     líneas, una al cargador y otra a esa base. En serie estaría mal, porque el
     cargador quedaría colgando de un calibre que no es el suyo. */
export function proteccionesExtra(tec, cfg) {
  const tipos = (cfg || {}).tipos_proteccion_extra || {};
  const tipo = t(tec.extra_tipo);
  if (!tipo || !tipos[tipo]) return [];
  const suyo = tipos[tipo];
  const amperios = t(tec.extra_a) || t(suyo.amperios);
  const polos = tec.fases || "2";
  return [{
    tipo,
    texto: suyo.texto || tipo.toUpperCase(),
    donde: suyo.donde || "linea",
    conBase: tipo === "dpn_schuko",
    polos,
    intensidad: amperios,
    rotulo: `${polos}x${amperios}`,
  }];
}

/* Cómo se cuenta cada una en la memoria y en el certificado. */
export function textoProteccion(p) {
  const donde = p.donde === "derivacion"
    ? "EN DERIVACIÓN DEL DIFERENCIAL"
    : "EN LA LÍNEA DEL PUNTO DE RECARGA";
  return `${p.texto} ${p.rotulo} A ${donde}`;
}

/* Lo que hay en el cuadro general de la vivienda DELANTE del subcuadro de
   recarga: un magnetotérmico y un diferencial.

   Pasa en el esquema 4, cuando en el cuadro de la vivienda no hay hueco para
   las protecciones del cargador: se montan en un subcuadro y en el cuadro
   general queda solo lo que protege la línea hasta él. Es del expediente, no
   un valor de siempre, y solo existe en los esquemas que diga la
   configuración: con cualquier otro no sale aunque el dato venga escrito, que
   es lo que impide que un resto se cuele en un documento. */
export function proteccionCabecera(datos, tec, cfg) {
  const suya = (cfg || {}).proteccion_cabecera;
  if (!suya || !t(datos.cab_tipo)) return null;
  if (!(suya.esquemas || []).includes(t(datos.esquema))) return null;
  const polos = tec.fases || "2";
  const selectivo = (t(datos.cab_dif_selectivo) || t(suya.dif_selectivo))
    .toLowerCase() === "si";
  return {
    polos,
    magneto: t(datos.cab_mag_a) || t(suya.magneto_a),
    difA: t(datos.cab_dif_a) || t(suya.dif_a),
    difMa: t(datos.cab_dif_ma) || t(suya.dif_ma),
    clase: (t(datos.cab_dif_clase) || t(suya.dif_clase)).toUpperCase(),
    selectivo,
    poderCorte: t(suya.poder_corte) || "6",
    rotulo: (t(suya.rotulo) || "CUADRO GENERAL DE MANDO Y PROTECCIÓN DE LA VIVIENDA").toUpperCase(),
    rotuloSubcuadro: (t(suya.rotulo_subcuadro) || "SUBCUADRO DEL PUNTO DE RECARGA").toUpperCase(),
  };
}

/* Cómo se cuenta en la memoria del MTD: el cuadro y, debajo, sus dos aparatos. */
export function lineasCabecera(c) {
  if (!c) return [];
  return [
    ...partir(c.rotulo + ":", ANCHO_MEMORIA),
    `MAGNETOTÉRMICO: ${c.polos}*${c.magneto}A`,
    `DIF: ${c.polos}*${c.difA}A/${c.difMa}mA; CLASE ${c.clase}`
      + (c.selectivo ? " SELECTIVO" : ""),
  ];
}

/* Y en el certificado, en un renglón. */
export function textoCabecera(c) {
  if (!c) return "";
  return `EN CUADRO GENERAL DE LA VIVIENDA: MAGNETOTÉRMICO ${c.polos}x${c.magneto} A `
    + `Y DIFERENCIAL ${c.polos}x${c.difA} A ${c.difMa} mA TIPO ${c.clase}`
    + (c.selectivo ? " SELECTIVO" : "");
}

export function lineasDescripcion(datos, tec, calc, cfg) {
  const plaza = t(datos.plaza_numero);
  const planta = t(datos.plaza_planta);
  // Viene de los valores tecnicos: ahi esta el cargador de siempre y, si en
  // este expediente se ha escrito otro, el otro.
  const desc = t(tec.descripcion_punto) || "PUNTO DE RECARGA V.E. TIPO 2";
  const origen = t(datos.origen_linea) || "CENTRALIZACIÓN DE CONTADORES";

  let cabecera;
  if (/\d[\d.,]*\s*k\s*w/i.test(desc)) {
    cabecera = `INSTALACIÓN DE ${desc}, DESDE ${origen}`;
  } else {
    cabecera = `INSTALACIÓN DE ${desc}, ${coma(calc.potencia_kw)} kW, DESDE ${origen}`;
  }
  if (plaza) cabecera += `, HASTA PLAZA DE GARAJE Nº ${plaza}`;
  if (planta) cabecera += `, EN PLANTA ${planta}`;
  cabecera += ".";

  let lineas = partir(cabecera.toUpperCase(), ANCHO_MEMORIA);
  lineas = lineas.concat([
    `CONDUCTORES: ${tec.cable_texto}`,
    // lo que hay en el cuadro de la vivienda, delante del subcuadro
    ...lineasCabecera(proteccionCabecera(datos, tec, cfg || {})),
    "CUADRO DE PUNTO DE RECARGA:",
    `IGA: ${tec.iga_fases}*${tec.iga_intensidad}A; 2P CURVA C`,
    `DIF: ${tec.dif_fases}*${tec.dif_intensidad}A/${tec.dif_sensibilidad}mA; `
      + `2P CLASE ${tec.dif_clase} "SI"`,
    "PROTECTOR SOBRETENSIONES TRANSITORIAS Y PERMANENTES",
  ]);

  // lo que se haya añadido al cuadro, que también hay que declararlo
  for (const p of proteccionesExtra(tec, cfg || {})) {
    lineas.push(textoProteccion(p));
  }

  const extra = t(datos.observaciones);
  if (extra) {
    lineas.push("");
    for (const parrafo of extra.split("\n")) {
      lineas = lineas.concat(partir(parrafo, ANCHO_MEMORIA) || [""]);
    }
  }
  return lineas.slice(0, RENGLONES_MEMORIA);
}

/* ══════════════ mapas de campos ══════════════ */

/* El poder de corte de lo que se añade al cuadro. Un DPN o un magnetotérmico
   de carril son de 6 kA, que es lo normal en una vivienda; el impreso pide el
   dato y no hay donde elegirlo, así que va puesto. */
const PODER_CORTE_ANADIDA = "6";

/* Las cuatro filas de «Datos técnicos dispositivos generales mando y
   protección» (página 3 del MTD), cada una con sus once huecos de izquierda a
   derecha: tipo, fases, sección, las dos casillas del ICP, y polos, intensidad
   y poder de corte del general, y polos, intensidad y sensibilidad del
   diferencial. Las dos últimas filas traen los nombres salteados: así vienen
   en el impreso. */
const FILAS_DISPOSITIVOS = [
  [313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323],
  [324, 325, 326, 327, 328, 329, 330, 331, 332, 333, 334],
  [335, 336, 337, 338, 67, 68, 69, 82, 83, 84, 109],
  [110, 111, 258, 339, 340, 341, 342, 343, 344, 345, 346],
];

/* Las protecciones GENERALES de la instalación, que es lo que piden el CIE
   («Int. General Instalación») y las casillas sueltas del MTD.

   Sin cabecera son las del cuadro del punto de recarga. Con cabecera, las
   generales son las del cuadro de la vivienda, que es de donde cuelga todo:
   su diferencial, y el magnetotérmico más pequeño de los dos, que es con el
   que se calcula la potencia máxima admisible. Si no casaran, el CIE daría
   error: 7,36 kW no son de un interruptor de 40 A. */
export function proteccionesGenerales(datos, tec, cfg) {
  const cabecera = proteccionCabecera(datos, tec, cfg);
  if (!cabecera) {
    return { igaA: tec.iga_intensidad, igaTexto: tec.iga_texto,
             difA: tec.dif_intensidad, difMa: tec.dif_sensibilidad };
  }
  const numero = (v, x) => {
    const n = parseFloat(String(v ?? "").replace(",", "."));
    return Number.isFinite(n) ? n : x;
  };
  const suyo = numero(tec.iga_intensidad, 32);
  const igaA = numero(cabecera.magneto, suyo) <= suyo ? cabecera.magneto : tec.iga_intensidad;
  return { igaA, igaTexto: `${cabecera.polos}X${igaA}`,
           difA: cabecera.difA, difMa: cabecera.difMa };
}

export function mapaMtd(datos, cfg, tec, calc) {
  const e = cfg.empresa || {};
  const f = cfg.valores_fijos_mtd || {};
  const { dia, mes, anio } = partesFecha(datos.fecha);
  const vacio = calc.caida_v ? punto(calc.caida_v) : "";
  const largo = calc.longitud ? punto(calc.longitud) : "";

  const m = {
    // página 1 · datos administrativos
    Texto1: t(datos.num_expediente),
    Texto2: t(datos.titular_nif),
    Texto3: t(datos.titular_nombre),
    Texto4: t(datos.titular_apellido1),
    Texto5: t(datos.titular_apellido2),
    Texto6: direccionUnaLinea("titular", datos),
    Texto7: t(datos.titular_localidad),
    Texto8: t(datos.titular_cp),
    Texto9: emplazamientoConPlaza(datos),
    Texto10: t(datos.empl_localidad),
    Texto11: t(datos.empl_cp),
    Texto12: f.uso,
    // página 1 · características generales
    Texto13: punto(calc.tension, 0),
    Texto15: f.grado_electrificacion,
    Texto17: f.memoria_por,
    Texto19: f.uso_instalacion,
    Texto21: f.punto_conexion,
    Texto22: f.tipo_acometida,
    Texto24: f.material_acometida,
    Texto25: f.cgp_tipo,
    Texto26: f.cgp_in_base,
    Texto27: f.cgp_in_cartucho,
    Texto28: f.lga_seccion,
    Texto29: f.lga_material,
    Texto30: tec.seccion,
    Texto31: tec.material,
    Texto32: f.igm_nominal,
    Texto33: f.igm_poder_corte,
    Texto34: f.num_derivaciones,
    // Presupuesto. Es obligatorio en el impreso. Dos columnas -Instalaciones
    // Interior y TOTAL- por tres filas: materiales, mano de obra y total.
    Texto217: f.presupuesto_materiales, Texto219: f.presupuesto_materiales,
    Texto224: f.presupuesto_mano_obra, Texto226: f.presupuesto_mano_obra,
    Texto231: f.presupuesto_total, Texto233: f.presupuesto_total,
    // Datos tecnicos del punto de medida. Venian puestos en la plantilla,
    // heredados de otro trabajo; ahora salen porque se han configurado.
    Texto252: f.num_suministros_monofasicos,
    // El emplazamiento, la ubicación y el tipo de puesta a tierra son
    // opciones excluyentes: las pone aplicarOpciones(), que ademas vacía las
    // demás de su fila. Si se escribieran aquí, marcar otra dejaría dos.
    Texto36: f.modulo_tipo,
    Texto37: f.modulo_situacion,
    Texto38: tec.iga_texto,
    Texto39: tec.dif_intensidad,
    Texto40: tec.dif_sensibilidad,
    Texto44: f.tierra_electrodos,
    Texto46: f.tierra_linea_enlace,
    Texto47: tec.conductor_proteccion,
    // página 1 · empresa instaladora
    Texto35: e.instalador_nombre,
    Texto49: e.instalador_num_certificado,
    Texto50: `${t(e.tipo_via)} ${t(e.nombre_via)}`.trim(),
    Texto51: e.numero,
    Texto52: e.municipio,
    Texto55: e.cp,
    Texto53: e.telefono,
    Texto56: e.email,
    Texto70: e.instalador_nombre,
    Texto71: e.lugar_firma,
    Texto72: dia,
    Texto73: mes,
    Texto74: anio,
    // página 2 · previsión de cargas
    Texto191: t(tec.descripcion_punto) || "PUNTO DE RECARGA V.E. TIPO 2",
    Texto194: punto(calc.potencia_kw),
    Texto195: punto(calc.potencia_kw),
    Texto211: punto(calc.potencia_kw),
    Texto212: punto(calc.potencia_kw),
    // página 3 · derivaciones individuales
    Texto273: "IRVE",
    Texto274: "1",
    Texto275: punto(calc.potencia_kw),
    Texto276: punto(calc.pot_max_admisible),
    Texto277: tec.iga_fases,
    Texto278: tec.seccion,
    Texto279: tec.material,
    Texto280: tec.aislamiento,
    Texto281: vacio,
    Texto282: tec.fusible_seguridad,
    // página 3 · dispositivos de mando y protección
    Texto313: "IRVE",
    Texto314: tec.iga_fases,
    Texto315: tec.seccion,
    Texto316: "X",
    Texto318: tec.iga_fases,
    Texto319: tec.iga_intensidad,
    Texto320: tec.iga_poder_corte,
    Texto321: tec.dif_fases,
    Texto322: tec.dif_intensidad,
    Texto323: tec.dif_sensibilidad,
    // página 4 · el punto de recarga va en "Otras instalaciones", fila 26
    Texto790: "IRVE",
    Texto791: punto(calc.potencia_kw),
    Texto792: punto(calc.tension, 0),
    Texto793: punto(calc.intensidad, 0),
    Texto794: tec.conductores_x_seccion,
    Texto795: tec.material,
    Texto796: tec.aislamiento,
    Texto797: tec.tipo_instalacion_di,
    Texto799: tec.diametro_tubo,
    Texto800: tec.num_tubos,
    Texto801: largo,
    Texto802: vacio,
    Texto803: punto(calc.pot_max_admisible),
    Texto804: punto(calc.potencia_kw),
    Texto805: tec.fusible_seguridad,
    Texto806: tec.iga_intensidad,
    Texto807: tec.dif_intensidad,
    // página 5 · circuitos internos
    Texto1518: punto(calc.potencia_kw),
    Texto1519: punto(calc.tension, 0),
    Texto1520: punto(calc.intensidad, 0),
    Texto1521: tec.conductores_x_seccion.toLowerCase(),
    Texto1522: tec.material,
    Texto1523: tec.aislamiento_circuito,
    Texto1524: tec.tipo_instalacion_circuito,
    Texto1525: largo,
    Texto1526: vacio,
    Texto1527: punto(calc.pot_max_admisible),
    Texto1528: punto(calc.potencia_kw),
    Texto1529: tec.fusible_seguridad,
  };

  // la plantilla trae la fila 4 rellena: se vacía para que no salga dos veces
  m.Texto416 = "";
  for (let n = 399; n <= 415; n++) m["Texto" + n] = "";

  // La segunda fila de los dispositivos de mando y protección (Texto324 a
  // Texto334, las mismas columnas que la primera). Si el cuadro lleva algo
  // más, ahí se declara, y solo en el apartado del magnetotérmico: sus polos
  // y su intensidad. El resto de la fila se queda en blanco, que la línea de
  // arriba ya lleva el general y el diferencial.
  const anadida = proteccionesExtra(tec, cfg)[0];
  if (anadida) {
    // la sección es la misma de arriba: protege ese cable, no otro
    m.Texto325 = anadida.polos;
    m.Texto326 = tec.seccion;
    m.Texto329 = anadida.polos;
    m.Texto330 = anadida.intensidad;
    m.Texto331 = PODER_CORTE_ANADIDA;
  }

  // Con protección de cabecera, la tabla sigue el orden de la instalación:
  // primero lo del cuadro general de la vivienda y luego lo del subcuadro.
  // Lo que había baja una fila -el punto de recarga a la segunda, lo añadido
  // a la tercera- y la primera es la cabecera.
  const cabecera = proteccionCabecera(datos, tec, cfg);
  if (cabecera) {
    const F = FILAS_DISPOSITIVOS;
    for (let fila = 2; fila >= 1; fila--) {
      F[fila].forEach((n, col) => { m["Texto" + n] = m["Texto" + F[fila - 1][col]] ?? ""; });
    }
    const [, fases, seccion, , , magP, magA, kA, difP, difA, difMa] = F[0];
    F[0].forEach(n => { m["Texto" + n] = ""; });
    m["Texto" + fases] = cabecera.polos;
    m["Texto" + seccion] = tec.seccion;
    m["Texto" + magP] = cabecera.polos;
    m["Texto" + magA] = cabecera.magneto;
    m["Texto" + kA] = cabecera.poderCorte;
    m["Texto" + difP] = cabecera.polos;
    m["Texto" + difA] = cabecera.difA;
    m["Texto" + difMa] = cabecera.difMa;
    // y en las casillas sueltas, las generales son las de la vivienda
    const g = proteccionesGenerales(datos, tec, cfg);
    m.Texto38 = g.igaTexto;
    m.Texto39 = g.difA;
    m.Texto40 = g.difMa;
    m.Texto806 = g.igaA;
    m.Texto807 = g.difA;
  }

  lineasDescripcion(datos, tec, calc, cfg).forEach((linea, i) => {
    m["Texto" + (1590 + i)] = linea;
  });

  return {
    mapa: m,
    casillas: {
      "Casilla de verificación69": true,
      "Casilla de verificación70": false,
      // "Documentación que se adjunta", última página. Venían marcadas en la
      // plantilla, heredadas de otro trabajo; ahora salen porque se han
      // configurado. Fila de arriba: unifilar y planos; abajo: croquis y otros.
      "Casilla de verificación1613": f.adjunta_esquema_unifilar !== false,
      "Casilla de verificación1614": f.adjunta_planos_planta !== false,
      "Casilla de verificación1615": f.adjunta_croquis_trazado !== false,
      "Casilla de verificación1616": f.adjunta_otros === true,
    },
  };
}

export function mapaAnexoIve(datos, cfg, tec, calc) {
  const e = cfg.empresa || {};
  const { dia, mes, anio } = partesFecha(datos.fecha);
  const p1 = "topmostSubform[0].Page1[0].";
  const vacio = calc.caida_v ? punto(calc.caida_v) : "";
  const largo = calc.longitud ? punto(calc.longitud) : "";

  const mapa = {
    "topmostSubform[0].Page5[0].CampoTexto52[0]": e.instalador_nombre,
    "dni DON": e.instalador_nif,
    [p1 + "CampoTexto46[0]"]: e.razon_social,
    CIF: e.nif,
    [p1 + "CampoTexto54[0]"]: e.direccion_una_linea,
    [p1 + "CampoTexto55[0]"]: e.cp,
    [p1 + "CampoTexto56[0]"]: e.municipio,
    [p1 + "CampoTexto57[0]"]: e.provincia,
    [p1 + "CampoTexto26[0]"]: coma(calc.potencia_kw),
    Dropdown2: t(datos.esquema) || "2",
    "Número de puntos de recarga": t(datos.num_puntos) || "1",
    [p1 + "CampoTexto12[0]"]: t(datos.empl_tipo_via),
    [p1 + "CampoTexto13[0]"]: t(datos.empl_nombre_via),
    [p1 + "CampoTexto14[0]"]: t(datos.empl_numero),
    [p1 + "CampoTexto15[0]"]: t(datos.empl_bloque),
    [p1 + "CampoTexto16[0]"]: t(datos.empl_escalera),
    [p1 + "CampoTexto17[0]"]: t(datos.empl_piso),
    [p1 + "CampoTexto18[0]"]: t(datos.empl_puerta),
    [p1 + "CampoTexto69[0]"]: e.lugar_firma,
    [p1 + "CampoTexto70[0]"]: dia,
    [p1 + "CampoTexto71[0]"]: mes,
    [p1 + "CampoTexto72[0]"]: anio,
    // OJO: en la página 2 los nombres de campo NO corresponden a su columna.
    // El orden real, comprobado por coordenada, es el de abajo.
    "P.Cálculo60": punto(calc.potencia_kw),
    "Tensión de Cálculo60": punto(calc.tension, 0),
    "Intensidad de Cálculo60": punto(calc.intensidad, 0),
    "nº Conductores-Sección60": tec.conductores_x_seccion,
    "Material conductor60": tec.material,
    "Asilamiento T.Nominal60": tec.aislamiento,
    "(ITC-BT-26)60": tec.tipo_instalacion_circuito,
    "Tipo de instalación60": largo,                       // Longitud Máxima (m)
    "Intensidad máxima admisible60": vacio,               // Caída de Tensión (V)
    "C/C PIA60": punto(calc.pot_max_admisible),           // Pot. Máx. Admisible
    Longitud60: punto(calc.potencia_kw),                  // Pot. Total Instalada
    "Caída de tensión60": tec.fusible_seguridad,          // Int. Fusible o P.I.A.
  };

  let elegida = "IRVEop4";
  if (calc.potencia_kw > 50) elegida = "IRVEop1";
  else if (t(datos.ubicacion_fisica).toLowerCase().startsWith("ext") && calc.potencia_kw > 10) {
    elegida = "IRVEop2";
  }
  const casillas = {};
  for (const i of [1, 2, 3, 4]) casillas[`IRVEop${i}`] = `IRVEop${i}` === elegida;
  return { mapa, casillas };
}

export const PISTAS_ANEXO_GARAJE = {
  "titular garaje": "Escriba aquí el nombre de la comunidad de propietarios",
  "NIF titular garaje": "CIF de la comunidad",
  "domicilio titular garaje": "Domicilio de la comunidad",
  "nº plaza": "Nº de plaza",
  "planta plaza": "Planta",
};

export function mapaAnexoGaraje(datos, cfg) {
  const { dia, mes, anio } = partesFecha(datos.fecha);
  const firma = quienFirma(datos);
  return {
    mapa: {
      "nombre titular": firma.nombre,
      Texto2: firma.nif,
      "domicilop titular": direccionUnaLinea("titular", datos),
      "nº plaza": t(datos.plaza_numero),
      "planta plaza": t(datos.plaza_planta),
      Texto6: direccionDelEdificio("empl", datos),
      "localidad garaje": t(datos.empl_localidad),
      "c.p. garaje": t(datos.empl_cp),
      "provincia garaje": t(datos.empl_provincia) || "MADRID",
      "titular garaje": t(datos.cp_nombre),
      "NIF titular garaje": t(datos.cp_nif),
      "domicilio titular garaje": t(datos.cp_domicilio),
      // El garaje está donde está la instalación, así que la comunidad que
      // lo tiene es de ese mismo municipio: si no se ha escrito otra cosa, se
      // pone la del emplazamiento.
      "localidad tit. garaje": t(datos.cp_localidad) || t(datos.empl_localidad),
      "C.P. titular garaje": t(datos.cp_cp) || t(datos.empl_cp),
      "provincia tit. garaje": t(datos.cp_provincia) || t(datos.empl_provincia)
        || "MADRID",
      // El "En ______, a __ de ____" de la firma. Va la localidad del
      // cliente, no la provincia: ese recuadro compartia campo con la
      // provincia del garaje y por eso ponia MADRID.
      "lugar firma": t(datos.titular_localidad) || t(datos.empl_localidad),
      dia, mes, año: anio,
    },
    casillas: {},
    pistas: PISTAS_ANEXO_GARAJE,
  };
}

export function mapaUnifilar(datos, cfg, tec, calc) {
  const e = cfg.empresa || {};
  const { dia, mes, anio } = partesFecha(datos.fecha);
  const p1 = "topmostSubform[0].Page1[0].";
  const titular = nombreDelTitular(datos);

  return {
    mapa: {
      // la línea que alimenta el punto de recarga
      "DERIVACION INDIVIDUAL": `${tec.conductores_unifilar} x ${tec.seccion} mm² `
        + `${tec.material} ${tec.aislamiento_texto}`,
      IMG1: `${tec.iga_fases}x${tec.iga_intensidad}`,
      IDG1: `${tec.dif_fases}x${tec.dif_intensidad}`,
      IDG1S: `${tec.dif_sensibilidad} mA`,
      IDG1C: tec.dif_clase,
      // pie del esquema
      NombreEmpresaInstaladora: e.razon_social,
      [p1 + "CampoTexto1[0]"]: titular,
      [p1 + "CampoTexto12[0]"]: t(datos.empl_tipo_via),
      [p1 + "CampoTexto13[0]"]: t(datos.empl_nombre_via),
      [p1 + "CampoTexto14[0]"]: t(datos.empl_numero),
      [p1 + "CampoTexto15[0]"]: t(datos.empl_bloque),
      [p1 + "CampoTexto16[0]"]: t(datos.empl_escalera),
      [p1 + "CampoTexto17[0]"]: t(datos.empl_piso),
      [p1 + "CampoTexto18[0]"]: t(datos.empl_puerta),
      [p1 + "CampoTexto70[0]"]: dia,
      [p1 + "CampoTexto71[0]"]: mes,
      [p1 + "CampoTexto72[0]"]: anio,
    },
    casillas: {},
  };
}

export function mapaAutorizacion(datos, cfg) {
  const e = cfg.empresa || {};
  const firma = quienFirma(datos);
  return {
    mapa: {
      Auto_Text1: firma.nombre,
      Auto_Text2: firma.nif,
      Auto_Text3: e.instalador_nombre,
      Auto_Text4: e.instalador_nif,
      Auto_Text5: direccionUnaLinea("empl", datos),
      Auto_Text6: [`${t(datos.empl_cp)} ${t(datos.empl_localidad)}`.trim(), textoPlaza(datos)]
        .filter(Boolean).join(" · "),
    },
    casillas: {},
  };
}

/* La solicitud BT-1134F1, con el impreso oficial de abril de 2024.

   El de antes estaba caducado: otra Dirección General, otra Consejería, y el
   apartado 6 con otros huecos. El oficial no trae campos rellenables -es un PDF
   plano-, así que la plantilla la arma herramientas/hacer_solicitud.py sacando
   las casillas de la propia tabla del impreso.

   En el apartado 6 ya no hay bloque, escalera, piso ni puerta: eso va dentro
   del nombre de la vía entre paréntesis, que es como lo rellenan en Industria. */
export function mapaSolicitud(datos, cfg) {
  const e = cfg.empresa || {};
  const { dia, mes, anio } = partesFecha(datos.fecha);
  const dentroDelaVia = [
    t(datos.empl_bloque) && `Bloque ${t(datos.empl_bloque)}`,
    t(datos.empl_escalera) && `Esc. ${t(datos.empl_escalera)}`,
    t(datos.empl_piso) && `Piso ${t(datos.empl_piso)}`,
    t(datos.empl_puerta) && `Puerta ${t(datos.empl_puerta)}`,
  ].filter(Boolean).join(", ");
  const viaEmpl = [t(datos.empl_nombre_via), dentroDelaVia && `(${dentroDelaVia})`]
    .filter(Boolean).join(" ");

  const mapa = {
    // 1 · titular
    titular_nif: t(datos.titular_nif),
    titular_ap1: t(datos.titular_apellido1),
    titular_ap2: t(datos.titular_apellido2),
    titular_nombre: t(datos.titular_nombre),
    titular_email: t(datos.titular_email),
    titular_tipo_via: t(datos.titular_tipo_via),
    titular_nombre_via: t(datos.titular_nombre_via),
    titular_numero: t(datos.titular_numero),
    titular_bloque: t(datos.titular_bloque),
    titular_escalera: t(datos.titular_escalera),
    titular_piso: t(datos.titular_piso),
    titular_puerta: t(datos.titular_puerta),
    titular_localidad: t(datos.titular_localidad),
    titular_provincia: t(datos.titular_provincia) || "MADRID",
    titular_cp: t(datos.titular_cp),
    titular_movil: t(datos.titular_movil),
    titular_fijo: t(datos.titular_fijo),
    // 2 · representante del titular, obligatorio si no es persona física
    repre_nif: t(datos.repre_nif),
    repre_ap1: t(datos.repre_apellido1),
    repre_ap2: t(datos.repre_apellido2),
    repre_nombre: t(datos.repre_nombre),
    repre_email: t(datos.repre_email),
    // 3 · empresa instaladora
    empresa_nif: e.nif,
    empresa_nombre: e.razon_social,
    empresa_email: e.email,
    empresa_categoria: t(e.categoria).toUpperCase(),
    empresa_registro: e.num_registro,
    empresa_instalador: e.instalador_nombre,
    empresa_tipo_via: e.tipo_via,
    empresa_nombre_via: e.nombre_via,
    empresa_numero: e.numero,
    empresa_piso: e.piso,
    empresa_puerta: e.puerta,
    empresa_localidad: e.municipio,
    empresa_provincia: e.provincia,
    empresa_cp: e.cp,
    empresa_movil: e.telefono,
    // 6 · emplazamiento
    empl_tipo_via: t(datos.empl_tipo_via),
    empl_nombre_via: viaEmpl,
    empl_numero: t(datos.empl_numero),
    empl_cp: t(datos.empl_cp),
    empl_localidad: t(datos.empl_localidad),
    // firma
    lugar_firma: e.lugar_firma,
    dia, mes, anio,
    otros: "AUTORIZACIÓN",
  };
  // 7 · nueva instalación · 8 · IRVE · 9 · lo que se aporta
  const casillas = {};
  ["marca_expediente_1", "marca_tipo_10", "marca_doc_1", "marca_doc_2",
   "marca_doc_3", "marca_doc_4", "marca_doc_5", "marca_doc_11", "marca_doc_15",
  ].forEach(n => { casillas[n] = true; });
  return { mapa, casillas };
}

export function celdasCie(datos, cfg, tec, calc) {
  const e = cfg.empresa || {};
  const f = cfg.valores_fijos_cie || {};
  const { corta } = partesFecha(datos.fecha);
  const distribuidora = t(datos.distribuidora) || distribuidoraPorCups(datos.cups, cfg);

  // «Información adicional». El punto de recarga va en su propio renglón y
  // cada renglón se parte a ANCHO_INFO: con un cargador de nombre largo
  // («PUNTO DE RECARGA VE TIPO 2 V2C TRYDAN MONOFÁSICO CON PROTECCIONES M5 +
  // BOTÓN TESLA») el segundo renglón se salía del papel por los dos lados,
  // porque esta celda no tiene nada impreso a la derecha que la limite.
  const renglones = [
    `IRVE DE USO ${(t(datos.uso_irve) || "PRIVADO").toUpperCase()} EN GARAJE `
      + `${(t(datos.tipo_garaje) || "COMUNITARIO").toUpperCase()} `
      + `${(t(datos.ubicacion_fisica) || "INTERIOR").toUpperCase()}`,
    `Nº DE PUNTOS DE CONEXIÓN: ${t(datos.num_puntos) || "1"}, `
      + `ESQUEMA ${t(datos.esquema) || "2"}.`,
    `${(t(tec.descripcion_punto) || "CONECTOR TIPO 2 MENNEKES").toUpperCase()}`,
    // lo que hay en el cuadro de la vivienda, delante del subcuadro
    textoCabecera(proteccionCabecera(datos, tec, cfg)),
    // lo que lleve el cuadro ademas del general y el diferencial
    ...proteccionesExtra(tec, cfg).map(textoProteccion),
    // y, para acabar: el certificado es solo de esto, lo demás ya estaba
    t(cfg.cie_info_resto).toUpperCase(),
  ].filter(Boolean);
  let lineasInfo = renglones.flatMap(l => partir(l, ANCHO_INFO));
  if (lineasInfo.length > RENGLONES_INFO) {
    const junto = `${renglones[0]}. ${renglones[1]}`;
    if (junto.length <= ANCHO_INFO_JUNTO) {
      lineasInfo = [junto, ...renglones.slice(2).flatMap(l => partir(l, ANCHO_INFO))];
    }
  }
  const info = lineasInfo.join("\n");

  return {
    B7: t(datos.titular_nif), H7: t(datos.titular_apellido1), P7: t(datos.titular_apellido2),
    D8: t(datos.titular_nombre), O8: t(datos.titular_email),
    D9: t(datos.titular_tipo_via), H9: t(datos.titular_nombre_via), U9: t(datos.titular_numero),
    C10: t(datos.titular_bloque), F10: t(datos.titular_escalera),
    H10: t(datos.titular_piso), J10: t(datos.titular_puerta), M10: t(datos.titular_localidad),
    C11: t(datos.titular_provincia) || "MADRID", I11: t(datos.titular_cp),
    M11: t(datos.titular_fijo), S11: t(datos.titular_movil),
    // «Representante (si procede)», justo debajo de la dirección del titular
    F12: nombreDelRepresentante(datos), T12: t(datos.repre_nif),
    C16: t(datos.empl_tipo_via), G16: t(datos.empl_nombre_via),
    S16: t(datos.empl_numero), U16: t(datos.empl_cp),
    C17: t(datos.empl_bloque), F17: t(datos.empl_escalera),
    H17: t(datos.empl_piso), J17: t(datos.empl_puerta), M17: t(datos.empl_localidad),
    E18: t(datos.ubicacion_contador) || "Local",
    M18: textoPlaza(datos),
    C20: f.actuacion, M20: t(datos.cups).replace(/\s/g, "").toUpperCase(), U20: f.superficie,
    D21: coma(calc.pot_max_admisible), J21: f.tipo_instalacion, U21: f.aforo,
    D22: f.pot_ampliada, J22: t(datos.tipo_suministro) || "Monofásico",
    M22: punto(calc.tension, 0), T22: tec.seccion,
    D23: f.pot_original, T23: f.esquema_distribucion,
    I24: f.punto_conexion, M24: f.tipo_acometida, T24: f.cgp_esquema,
    J25: proteccionesGenerales(datos, tec, cfg).igaA, P25: f.prot_sobretensiones, U25: f.int_diferencial,
    F26: distribuidora, A28: info,
    B30: e.nif, H30: e.razon_social, G31: e.categoria, R31: e.num_registro,
    E32: e.instalador_nombre, S32: e.instalador_nif,
    D33: e.tipo_via, H33: e.nombre_via, Q33: e.numero, U33: e.cp,
    C34: e.municipio, I34: e.provincia, M34: e.telefono, R34: e.email,
    L38: f.documentacion, A40: f.rd1890, A42: f.itc_bt_51,
    // El impreso ya trae escrito "En": aqui va el lugar y la fecha
    B43: [t(e.lugar_firma) || t(e.municipio), corta].filter(Boolean).join(" A "),
    S51: f.resistencia_tierra, S52: f.resistencia_aislamiento, S53: f.otras_verificaciones,
  };
}

/* Opciones excluyentes: filas del impreso donde solo puede ir marcada una.
   «Puesta a tierra: Picas / Placas / Mallas» es una; «Emplazamiento: Planta
   Baja / Entresuelo / 1º Sótano / Cada 6 Plantas / En Cada Planta», otra.

   Marcar una **vacía las demás de su grupo**, siempre. Antes la X de Picas
   estaba escrita a pelo en el mapa y elegir Mallas dejaba las dos marcadas: el
   documento salía mal y no había forma de verlo hasta abrirlo.

   Los grupos se declaran en la configuración, no aquí: así se puede añadir uno
   nuevo sin tocar el programa. */
export function aplicarOpciones(partes, cfg, archivo) {
  const grupos = (cfg.opciones_excluyentes || {})[archivo];
  if (!grupos) return partes;
  const fijos = cfg[archivo === "MTD.pdf" ? "valores_fijos_mtd" : "valores_fijos_cie"] || {};
  for (const [clave, g] of Object.entries(grupos)) {
    const elegida = t(fijos[clave]);
    for (const [nombre, campo] of Object.entries(g.opciones || {})) {
      partes.mapa[campo] = nombre === elegida ? (g.marca || "X") : "";
    }
  }
  return partes;
}

/* Cuál de las opciones de un grupo ocupa este hueco, si es que ocupa alguno.
   Lo usan los extras -para no dejar dos marcadas- y la pantalla, para enseñar
   la fila entera en vez del hueco suelto. */
export function grupoDelCampo(cfg, archivo, campo) {
  const grupos = (cfg.opciones_excluyentes || {})[archivo] || {};
  for (const [clave, g] of Object.entries(grupos)) {
    for (const [nombre, suyo] of Object.entries(g.opciones || {})) {
      if (suyo === campo) return { clave, grupo: g, nombre };
    }
  }
  return null;
}

/* Ajustes por documento: campos que el usuario ha elegido rellenar desde la
   pantalla de Configuración, sin tocar el código. Van encima de lo que pone la
   aplicación, porque si alguien los escribe ahí a mano es que los quiere así.
   Un valor de sí/no es una casilla; cualquier otra cosa, texto. */
export function aplicarExtras(partes, extras, cfg = {}, archivo = "") {
  if (!extras) return partes;
  for (const [campo, valor] of Object.entries(extras)) {
    if (valor === true || valor === false) { partes.casillas[campo] = valor; continue; }
    if (t(valor) === "") continue;
    partes.mapa[campo] = t(valor);
    // Si el hueco es una de las opciones de una fila, las demás se vacían:
    // marcar a mano una segunda no puede dejar el documento con dos.
    const g = grupoDelCampo(cfg, archivo, campo);
    if (g) {
      for (const otro of Object.values(g.grupo.opciones || {})) {
        if (otro !== campo) partes.mapa[otro] = "";
      }
    }
  }
  return partes;
}

/* ══════════════ las protecciones añadidas, dibujadas ══════════════ */

/* Medido sobre docs/plantillas/UNIFILAR.pdf después de pasarle
   herramientas/hacer_unifilar.py, que es quien hace el sitio.
   Todo en coordenadas del impreso, contando desde arriba. */
const UNI = {
  alto: 842,
  busX: 420.7,
  bajoDiferencial: 249,
  hastaRecuadro: 345,
  calco: { x0: 398, y0: 217, x1: 434, y1: 236 },   // el interruptor del esquema
  primero: 262,
  paso: 34,
  rotuloX1: 398.9,
  ramaX: 465,
  baseX: 505,
  grosor: 0.9,
  // La protección de cabecera: sube desde el arranque de la línea
  cabX: 135.3,              // donde arranca la línea de la derivación
  cabLineaY: 158.2,         // a qué altura
  cabArribaY: 72,           // hasta dónde sube el tramo nuevo
  cabMagY: 78,              // el magnetotérmico
  cabDifY: 106,             // el diferencial
  calcoDif: { x0: 399.5, y0: 217, x1: 434, y1: 249.8 },   // el diferencial entero
  cabCaja: { x0: 76, y0: 68, x1: 160, y1: 148 },          // recuadro del cuadro general
  subCaja: { x0: 366, y0: 166, x1: 452, y1: 268 },        // recuadro del subcuadro
  subCajaRamaX1: 516,       // hasta donde llega si hay base schuko en derivación
  azul: [0.1, 0.3, 0.7],
  origenBajo: 11,           // el nombre del origen, bajo el arranque de la línea
};

/* El dibujo del impreso va con el cero arriba; pdf-lib lo cuenta desde abajo. */
const arriba = y => UNI.alto - y;

/* La base de enchufe: media circunferencia, su diámetro y la barra de tierra,
   que es lo que distingue una schuko de una base sin toma de tierra. Se dibuja
   con un trazado, que en pdf-lib sí cuenta la y hacia abajo. */
function schukoPath(largo) {
  const r = 6.5, c = largo;
  return `M 0 0 L ${c} 0`
    + ` M ${c} ${-r} A ${r} ${r} 0 0 1 ${c} ${r}`
    + ` M ${c} ${-r} L ${c} ${r}`
    + ` M ${c + 3} ${-4} L ${c + 3} ${4}`;
}

/* Añade al esquema los aparatos que lleve el cuadro además de los de serie.

   El símbolo del interruptor no se redibuja: se calca el que ya trae el
   esquema y se estampa donde toca, así que el trazo es el mismo.

   Los de la línea del cargador van en la vertical, uno debajo de otro. Los de
   derivación salen hacia la derecha: del diferencial parten dos líneas, una al
   cargador y otra a la base de enchufe. Por eso las derivaciones se dibujan
   primero, pegadas al diferencial: si salieran por debajo, el cargador y la
   base colgarían del mismo calibre y el esquema estaría mal. */
export async function dibujarProtecciones(doc, pagina, plantilla, protecciones, lib) {
  if (!protecciones || !protecciones.length) return 0;
  const { PDFDocument, rgb, StandardFonts } = lib;
  const fuente = await PDFDocument.load(plantilla, { updateMetadata: false });
  const c = UNI.calco;
  const recorte = await doc.embedPage(fuente.getPage(0), {
    left: c.x0, right: c.x1, bottom: arriba(c.y1), top: arriba(c.y0),
  });
  const ancho = c.x1 - c.x0, alto = c.y1 - c.y0;
  const desvio = UNI.busX - c.x0;
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const negro = rgb(0, 0, 0);

  const ordenadas = protecciones.filter(p => p.donde === "derivacion")
    .concat(protecciones.filter(p => p.donde !== "derivacion"));
  let puestos = 0;
  for (const p of ordenadas.slice(0, 2)) {
    const y = UNI.primero + puestos * UNI.paso;
    if (y + alto > UNI.hastaRecuadro - 6) break;
    const enRama = p.donde === "derivacion";
    const eje = enRama ? UNI.ramaX : UNI.busX;
    if (enRama) {
      pagina.drawLine({
        start: { x: UNI.busX, y: arriba(y) }, end: { x: eje, y: arriba(y) },
        thickness: UNI.grosor, color: negro,
      });
    }
    pagina.drawPage(recorte, {
      x: eje - desvio, y: arriba(y + alto), width: ancho, height: alto,
    });
    if (p.rotulo) {
      const w = helv.widthOfTextAtSize(p.rotulo, 8);
      if (enRama) {
        pagina.drawText(p.rotulo, { x: eje - w / 2, y: arriba(y - 3),
                                    size: 8, font: helv, color: negro });
      } else {
        pagina.drawText(p.rotulo, { x: UNI.rotuloX1 - w, y: arriba(y + 12),
                                    size: 8, font: helv, color: negro });
      }
    }
    if (p.conBase) {
      pagina.drawSvgPath(schukoPath(UNI.baseX - eje), {
        x: eje, y: arriba(y + alto), borderColor: negro,
        borderWidth: UNI.grosor, color: undefined,
      });
    }
    puestos++;
  }
  return puestos;
}

/* La protección de cabecera, delante de todo, y un recuadro por cuadro.

   Del arranque de la línea sube un tramo, y sobre él van los dos aparatos del
   cuadro general de la vivienda, calcados del propio esquema: el interruptor
   hace de magnetotérmico y el diferencial es el diferencial. Con dos cuadros
   en el papel hay que decir cuál es cuál, así que cada uno lleva su recuadro
   de trazos y su nombre: el de la vivienda y el subcuadro del punto de
   recarga, que abarca también lo que se haya añadido a su línea.

   Sin cabecera no se dibuja nada: el esquema sale como siempre. */
export async function dibujarCabecera(doc, pagina, plantilla, cabecera, protecciones, lib) {
  if (!cabecera) return false;
  const { PDFDocument, rgb, StandardFonts } = lib;
  const fuente = await PDFDocument.load(plantilla, { updateMetadata: false });
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const negro = rgb(0, 0, 0);
  const azul = rgb(...UNI.azul);
  const desvio = UNI.busX;      // la vertical dentro del papel de origen

  pagina.drawLine({
    start: { x: UNI.cabX, y: arriba(UNI.cabArribaY) },
    end: { x: UNI.cabX, y: arriba(UNI.cabLineaY) },
    thickness: UNI.grosor, color: negro,
  });

  const calcar = async (c, y) => {
    const recorte = await doc.embedPage(fuente.getPage(0), {
      left: c.x0, right: c.x1, bottom: arriba(c.y1), top: arriba(c.y0),
    });
    pagina.drawPage(recorte, {
      x: UNI.cabX - (desvio - c.x0), y: arriba(y + (c.y1 - c.y0)),
      width: c.x1 - c.x0, height: c.y1 - c.y0,
    });
  };
  await calcar(UNI.calco, UNI.cabMagY);
  await calcar(UNI.calcoDif, UNI.cabDifY);

  // los rótulos, a la izquierda y acabando donde acaban los del otro cuadro
  const hasta = UNI.cabX - (UNI.busX - UNI.rotuloX1);
  const rotular = (texto, y) => {
    const w = helv.widthOfTextAtSize(texto, 8);
    pagina.drawText(texto, { x: hasta - w, y: arriba(y), size: 8, font: helv, color: negro });
  };
  rotular(`${cabecera.polos}X${cabecera.magneto}`, UNI.cabMagY + 12);
  rotular(`${cabecera.polos}X${cabecera.difA}`, UNI.cabDifY + 12);
  rotular(`${cabecera.difMa} MA`, UNI.cabDifY + 24);
  rotular(cabecera.clase + (cabecera.selectivo ? " S" : ""), UNI.cabDifY + 36);

  const recuadro = c => pagina.drawRectangle({
    x: c.x0, y: arriba(c.y1), width: c.x1 - c.x0, height: c.y1 - c.y0,
    borderColor: azul, borderWidth: 0.7, borderDashArray: [3, 2], color: undefined,
  });

  // el cuadro general de la vivienda, con su nombre a la derecha
  recuadro(UNI.cabCaja);
  partir(cabecera.rotulo, 26).forEach((linea, i) => {
    pagina.drawText(linea, { x: UNI.cabCaja.x1 + 5, y: arriba(UNI.cabCaja.y0 + 14 + 9 * i),
                             size: 7, font: helv, color: azul });
  });

  // el subcuadro, que crece con lo que se haya añadido a su línea
  const sub = { ...UNI.subCaja, ...cajaConLoAnadido(protecciones) };
  recuadro(sub);
  partir(cabecera.rotuloSubcuadro, 10).forEach((linea, i) => {
    const w = helv.widthOfTextAtSize(linea, 7);
    pagina.drawText(linea, { x: sub.x0 - 5 - w, y: arriba(sub.y0 + 40 + 9 * i),
                             size: 7, font: helv, color: azul });
  });
  return true;
}

/* De dónde sale la línea. En los esquemas con contador en la centralización
   del edificio (1, 2 y 3) el arranque lleva su nombre; en los 4 la línea sale
   de un cuadro, que es lo que dibuja la protección de cabecera, y no se pone.
   Qué esquemas y qué texto, lo dice `rotulo_origen` en la configuración. */
export function rotuloOrigen(datos, cfg) {
  const suyo = (cfg || {}).rotulo_origen;
  if (!suyo || !(suyo.esquemas || []).includes(t(datos.esquema))) return "";
  return t(suyo.texto).toUpperCase();
}

export async function dibujarOrigen(doc, pagina, texto, lib) {
  if (!texto) return false;
  const { rgb, StandardFonts } = lib;
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  // en renglones cortos: más allá está la marca del cable, que cruza la línea
  partir(texto, 17).forEach((linea, i) => {
    pagina.drawText(linea, { x: UNI.cabX, y: arriba(UNI.cabLineaY + UNI.origenBajo + 9 * i),
                             size: 7, font: helv, color: rgb(...UNI.azul) });
  });
  return true;
}

/* Hasta dónde tiene que llegar el recuadro del subcuadro para abarcar lo que
   se haya añadido: hacia abajo, un aparato más por cada uno; hacia la derecha,
   la base de enchufe si la hay. */
function cajaConLoAnadido(protecciones) {
  const puestas = (protecciones || []).slice(0, 2);
  if (!puestas.length) return {};
  const alto = UNI.calco.y1 - UNI.calco.y0;
  const caja = { y1: UNI.primero + (puestas.length - 1) * UNI.paso + alto + 8 };
  if (puestas.some(p => p.donde === "derivacion")) caja.x1 = UNI.subCajaRamaX1;
  return caja;
}

/* ══════════════ generar el expediente ══════════════ */

const DOCUMENTOS = [
  // El MTD lleva dos botones y un aviso que el propio impreso marca como
  // "no imprimir": se quitan. Y se entrega aplanado, que es como sale al
  // pulsar Imprimir, con los datos ya fijos.
  { archivo: "MTD.pdf", nombre: "MTD - Memoria Tecnica de Diseno.pdf", tipo: "mtd",
    quitarBotones: true, aplanar: true },
  { archivo: "ANEXO_IVE.pdf", nombre: "Anexo IVE - declaracion ITC-BT-52.pdf", tipo: "anexo_ive" },
  { archivo: "UNIFILAR.pdf", nombre: "Esquema unifilar.pdf", tipo: "unifilar" },
  { archivo: "SOLICITUD.pdf", nombre: "Solicitud de inscripcion BT-1134F1.pdf", tipo: "solicitud" },
  { archivo: "AUTORIZACION.pdf", nombre: "Autorizacion del titular al instalador.pdf", tipo: "autorizacion" },
  { archivo: "ANEXO_GARAJE.pdf", nombre: "Anexo - inspeccion periodica del garaje.pdf", tipo: "anexo_garaje" },
];

/* `opciones.aplanar = false` entrega el MTD con sus campos en vez de aplanado.
   Solo lo usa herramientas/comparar.py: los dos motores aplanan con librerias
   distintas y el dibujo no sale byte a byte igual (Python pierde algun acento
   y recorta alguna palabra larga), asi que la comparacion se hace antes. */
/* Lo que ESTE expediente marca distinto de lo fijado en Configuración.

   En el MTD hay filas donde solo va una marca -la ubicación de los contadores,
   el emplazamiento, el tipo de puesta a tierra-, y cuál se marca se elige una
   vez en Configuración. Pero una vivienda unifamiliar tiene el contador en un
   CPM, no en una centralización, y eso no es un ajuste del instalador: es de
   ese expediente. Así que el expediente puede traer `mtd_<grupo>` y manda él.

   Viaja en los datos, no se deduce del esquema, por dos razones: el motor de
   Python no ve el formulario, y un expediente hecho antes de que esto
   existiera no lo trae, de modo que su MTD sale como salió.

   Si lo que trae no es una opción de ese grupo, se ignora.

   Y si no trae nada, manda la regla de su esquema (`por_esquema.<esquema>.mtd`):
   un 4a no puede salir con centralización de contadores ni con una planta
   marcada, venga de donde venga -un borrador, una obra del panel, un
   expediente antiguo-. En la regla, un grupo con "" quiere decir «ninguna
   marcada»: la vivienda unifamiliar no tiene planta de contadores. */
export function conLoDelExpediente(cfg, datos) {
  const grupos = (cfg.opciones_excluyentes || {})["MTD.pdf"] || {};
  const regla = ((cfg.por_esquema || {})[t((datos || {}).esquema)] || {}).mtd || {};
  const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);
  let fijos = null;
  const decididos = new Set();      // los huecos de las filas que ya están decididas
  for (const [clave, g] of Object.entries(grupos)) {
    const suya = t((datos || {})["mtd_" + clave]);
    let valor;
    if (suya && tiene(g.opciones, suya)) valor = suya;
    else if (tiene(regla, clave)
             && (t(regla[clave]) === "" || tiene(g.opciones, t(regla[clave])))) {
      valor = t(regla[clave]);
    } else continue;
    fijos = fijos || { ...(cfg.valores_fijos_mtd || {}) };
    fijos[clave] = valor;
    Object.values(g.opciones || {}).forEach(campo => decididos.add(campo));
  }
  if (!fijos) return cfg;
  // Una X puesta a mano sobre la hoja, en Configuración, va encima de todo lo
  // demás. Pero en estas filas no puede: si alguien marcó «Centralización
  // Panel» y «1º Sótano» para sus garajes comunitarios, un 4a salía con ellas
  // aunque la regla dijera CPM. Lo que decide el expediente manda sobre eso.
  const extras = { ...(cfg.extras || {}) };
  const suyos = extras["MTD.pdf"];
  if (suyos && Object.keys(suyos).some(c => decididos.has(c))) {
    extras["MTD.pdf"] = Object.fromEntries(
      Object.entries(suyos).filter(([c]) => !decididos.has(c)));
  }
  return { ...cfg, valores_fijos_mtd: fijos, extras };
}

export async function generarExpediente(datos, cfg, cargarPlantilla, lib, opciones) {
  cfg = conLoDelExpediente(cfg, datos);
  const aplanarMtd = !(opciones && opciones.aplanar === false);
  const tec = valoresTecnicos(datos, cfg);
  const calc = calcular(datos, tec, cfg);
  const avisos = [...calc.avisos];
  const documentos = [];

  const cups = validarCups(datos.cups);
  if (cups.valido === false) {
    avisos.push("El CUPS no pasa la comprobación de las dos letras de control. "
      + "Revísalo antes de presentar el certificado.");
  } else if (cups.valido === null) {
    avisos.push("No has escrito el CUPS, así que el CIE saldrá como incompleto.");
  }
  if (validarNif(datos.titular_nif) === false) {
    avisos.push("El NIF del titular no pasa la comprobación de la letra de control.");
  }
  if (validarNif(datos.repre_nif) === false) {
    avisos.push("El NIF del representante no pasa la comprobación de la letra de control.");
  }
  if (esEmpresa(datos) && !(nombreDelRepresentante(datos) && t(datos.repre_nif))) {
    avisos.push("El titular es una empresa, así que hace falta su representante legal "
      + "con nombre y NIF: es quien firma por ella. Va en el CIE, debajo de la "
      + "dirección del titular, en el apartado 2 de la solicitud y en los dos "
      + "documentos que se firman.");
  }
  if (calc.potencia_kw > calc.pot_max_admisible + 0.01) {
    avisos.push(`El punto pide ${coma(calc.potencia_kw)} kW pero las protecciones de `
      + `${punto(calc.intensidad_proteccion, 0)} A solo admiten `
      + `${coma(calc.pot_max_admisible)} kW. Sube la protección o baja la potencia.`);
  }

  // Si el usuario ha pegado algún símbolo que las fuentes del PDF no admiten,
  // se ha quitado al escribirlo. Mejor avisarlo que dejarlo pasar callando.
  const raros = new Set();
  for (const valor of Object.values(datos)) {
    if (typeof valor === "string") {
      limpiarParaPdf(valor).quitados.forEach(c => raros.add(c));
    }
  }
  if (raros.size) {
    avisos.push(`He quitado de los documentos ${[...raros].map(c => `«${c}»`).join(", ")}`
      + ": los impresos oficiales no admiten esos símbolos. Revisa que el texto "
      + "siga diciendo lo que querías.");
  }

  const incluirGaraje = !!datos.incluir_anexo_garaje;
  if (incluirGaraje && !t(datos.cp_nombre)) {
    avisos.push("No has puesto los datos de la comunidad de propietarios. En el anexo "
      + "del garaje esos huecos salen en gris, indicando lo que hay que escribir, "
      + "para que los rellene el cliente desde el PDF. Dile que borre el texto gris "
      + "al escribir encima: si no lo hace, se imprime tal cual.");
  }

  for (const doc of DOCUMENTOS) {
    if (doc.tipo === "anexo_garaje" && !incluirGaraje) continue;
    try {
      let partes;
      if (doc.tipo === "mtd") partes = mapaMtd(datos, cfg, tec, calc);
      else if (doc.tipo === "anexo_ive") partes = mapaAnexoIve(datos, cfg, tec, calc);
      else if (doc.tipo === "unifilar") partes = mapaUnifilar(datos, cfg, tec, calc);
      else if (doc.tipo === "solicitud") partes = mapaSolicitud(datos, cfg);
      else if (doc.tipo === "autorizacion") partes = mapaAutorizacion(datos, cfg);
      else partes = mapaAnexoGaraje(datos, cfg);

      aplicarOpciones(partes, cfg, doc.archivo);
      aplicarExtras(partes, (cfg.extras || {})[doc.archivo], cfg, doc.archivo);

      const plantilla = await cargarPlantilla(doc.archivo);
      const r = await rellenarPdf(
        plantilla, partes.mapa, partes.casillas, cfg, partes.pistas, lib,
        { quitarBotones: doc.quitarBotones, aplanar: doc.aplanar && aplanarMtd,
          // el unifilar lleva encima lo que se haya añadido al cuadro
          despues: doc.tipo !== "unifilar" ? null : async (pdf, pagina) => {
            const anadidas = proteccionesExtra(tec, cfg);
            await dibujarProtecciones(pdf, pagina, plantilla, anadidas, lib);
            // y, si lo hay, el cuadro de la vivienda delante del subcuadro
            await dibujarCabecera(pdf, pagina, plantilla,
                                  proteccionCabecera(datos, tec, cfg), anadidas, lib);
            // o, si la línea sale de la centralización, su nombre
            await dibujarOrigen(pdf, pagina, rotuloOrigen(datos, cfg), lib);
          } });
      documentos.push({ nombre: doc.nombre, ok: true, bytes: r.bytes,
                        campos: r.escritos, faltan: r.noEncontrados });
    } catch (err) {
      documentos.push({ nombre: doc.nombre, ok: false, error: String(err).slice(0, 160) });
    }
  }

  // el CIE
  try {
    const celdas = {};
    const crudas = { ...celdasCie(datos, cfg, tec, calc),
                     ...((cfg.extras || {}).CIE || {}) };
    for (const [k, v] of Object.entries(crudas)) celdas[k] = mayus(v, cfg);
    const cie = await generarCie(celdas, mayus(cups.texto, cfg), cargarPlantilla, lib);
    documentos.push({ nombre: "CIE.pdf", ok: true, bytes: cie.bytes,
                      estado: cie.estado, identificador: cie.identificador });
    if (cie.estado && !cie.estado.toUpperCase().includes("COMPLET")) {
      avisos.push(`El CIE sale como «${cie.estado}». Repasa los datos que falten.`);
    }
  } catch (err) {
    documentos.push({ nombre: "CIE.pdf", ok: false, error: String(err).slice(0, 160) });
  }

  return {
    carpeta: nombreCarpeta(datos),
    documentos,
    avisos,
    identificador: (documentos.find(d => d.identificador) || {}).identificador || "",
    calculo: {
      intensidad: Number(calc.intensidad.toFixed(2)),
      caida_v: Number(calc.caida_v.toFixed(2)),
      caida_pct: Number(calc.caida_pct.toFixed(2)),
      pot_max_admisible: Number(calc.pot_max_admisible.toFixed(2)),
    },
  };
}
