/**
 * Validaciones y modelo de los formularios de inscripción (menores y personas adultas).
 *
 * Este archivo lo usan tanto el servidor (Node 24 ejecuta TypeScript sin compilar,
 * solo quitando los tipos) como la web (Vite). Así las reglas son exactamente las
 * mismas en el navegador y en el servidor. Por eso no usa `enum` ni otras
 * construcciones que Node no sabe quitar.
 *
 * ⚠ Hay una copia idéntica en los dos repositorios (ms-secretaria-api y frt-secretaria-main).
 *   Si cambias algo, cámbialo en ambos: la API rechazaría lo que la web da por bueno (o al revés).
 *   Comprobación rápida: `sha256sum shared/validation.ts` debe dar lo mismo en los dos.
 */

/* ---------------------------------------------------------------- Tipos */

export type SiNo = 'si' | 'no' | '';

export interface Rama {
  id: string;
  nombre: string;
  edadMin: number;
  edadMax: number;
  activa: boolean;
}

export interface Parametros {
  ramas: Rama[];
  sexos: string[];
  gruposSanguineos: string[];
  /** 'hoy': edad el día de la firma. 'fin_anio': edad que cumple el 31 de diciembre del año en curso. */
  edadReferencia: 'hoy' | 'fin_anio';
  edadDniObligatorio: number;
  ronda: string;
}

export interface Menor {
  nombre: string;
  apellidos: string;
  sexo: string;
  fechaNacimiento: string; // AAAA-MM-DD
  dni: string;
  rama: string;
  direccion: string;
  cp: string;
  localidad: string;
  provincia: string;
  telefonoFijo: string;
  movil: string;
  nss: string;
  email: string;
  fechaIngreso: string; // AAAA-MM-DD
}

export interface Tutor {
  presente: boolean;
  nombre: string;
  apellidos: string;
  fechaNacimiento: string;
  dni: string;
  mismaDireccion: boolean;
  direccion: string;
  cp: string;
  localidad: string;
  provincia: string;
  profesion: string;
  telefonoFijo: string;
  movil: string;
  email: string;
}

export interface Salud {
  peso: string;
  grupoSanguineo: string;
  enfermedades: string;
  alergias: string;
  problemasLeves: string;
  atencionEspecial: string;
  observaciones: string;
}

export interface Autorizaciones {
  declaracion: boolean;
  urgenciaMedica: boolean;
  medicacion: boolean;
  mensajeriaAdulto: SiNo;
  mensajeriaMenor: SiNo;
  imagenes: SiNo;
  informado: boolean;
}

export interface Inscripcion {
  menor: Menor;
  /** [0] = Padre o tutor, [1] = Madre o tutora (como en la plantilla). */
  tutores: [Tutor, Tutor];
  salud: Salud;
  autorizaciones: Autorizaciones;
  /** Índice del tutor que firma (0 o 1). */
  firmante: 0 | 1;
  /** Custodia compartida: el otro tutor también firma (con un enlace que le llega por correo). */
  custodiaCompartida: boolean;
}

/** Consentimiento que firma el propio menor de 14 años o más (págs. 4 y 5 de la plantilla). */
export interface AutorizacionesMenor {
  mensajeria: SiNo;
  imagenes: SiNo;
  informado: boolean;
}

/** A partir de esta edad el menor firma su propio consentimiento (art. 7 LOPDGDD). */
export const EDAD_CONSENTIMIENTO_MENOR = 14;
/** Días que vale el enlace de firma del menor o del otro tutor. */
export const DIAS_ENLACE_FIRMA = 7;

export type Errores = Record<string, string>;

/* ---------------------------------------------------------- Valores vacíos */

export const tutorVacio = (presente = true): Tutor => ({
  presente,
  nombre: '',
  apellidos: '',
  fechaNacimiento: '',
  dni: '',
  mismaDireccion: true,
  direccion: '',
  cp: '',
  localidad: '',
  provincia: '',
  profesion: '',
  telefonoFijo: '',
  movil: '',
  email: '',
});

export const inscripcionVacia = (hoy = hoyISO()): Inscripcion => ({
  menor: {
    nombre: '',
    apellidos: '',
    sexo: '',
    fechaNacimiento: '',
    dni: '',
    rama: '',
    direccion: '',
    cp: '',
    localidad: '',
    provincia: '',
    telefonoFijo: '',
    movil: '',
    nss: '',
    email: '',
    fechaIngreso: hoy,
  },
  tutores: [tutorVacio(true), tutorVacio(true)],
  salud: {
    peso: '',
    grupoSanguineo: '',
    enfermedades: '',
    alergias: '',
    problemasLeves: '',
    atencionEspecial: '',
    observaciones: '',
  },
  autorizaciones: {
    declaracion: false,
    urgenciaMedica: false,
    medicacion: false,
    mensajeriaAdulto: '',
    mensajeriaMenor: '',
    imagenes: '',
    informado: false,
  },
  firmante: 0,
  custodiaCompartida: false,
});

export const autorizacionesMenorVacias = (): AutorizacionesMenor => ({ mensajeria: '', imagenes: '', informado: false });

export const PARAMETROS_POR_DEFECTO: Parametros = {
  ramas: [
    { id: 'castores', nombre: 'Castores', edadMin: 7, edadMax: 9, activa: true },
    { id: 'lobatos', nombre: 'Lobatos', edadMin: 9, edadMax: 12, activa: true },
    { id: 'rangers', nombre: 'Rangers', edadMin: 12, edadMax: 15, activa: true },
    { id: 'pioneros', nombre: 'Pioneros', edadMin: 15, edadMax: 18, activa: true },
  ],
  sexos: ['Masculino', 'Femenino'],
  gruposSanguineos: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', '0+', '0-', 'No lo sé'],
  edadReferencia: 'hoy',
  edadDniObligatorio: 14,
  ronda: '',
};

/* ------------------------------------------------------------- Utilidades */

export const LIMITES = { corto: 80, medio: 160, largo: 1000 } as const;

export function hoyISO(d = new Date()): string {
  // Fecha local (no UTC) para que a las 00:30 no sea «ayer».
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Ronda scout: de septiembre a agosto («2026-2027»). */
export function rondaActual(d = new Date(), override = ''): string {
  if (override.trim()) return override.trim();
  const y = d.getFullYear();
  return d.getMonth() >= 8 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

export function parseFecha(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null;
  return d;
}

export function fechaES(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Años cumplidos en `en`. */
export function edad(nacimientoISO: string, en: Date): number | null {
  const n = parseFecha(nacimientoISO);
  if (!n) return null;
  let a = en.getFullYear() - n.getFullYear();
  const antes = en.getMonth() < n.getMonth() || (en.getMonth() === n.getMonth() && en.getDate() < n.getDate());
  if (antes) a -= 1;
  return a;
}

export function fechaReferencia(p: Pick<Parametros, 'edadReferencia'>, hoy = new Date()): Date {
  return p.edadReferencia === 'fin_anio' ? new Date(hoy.getFullYear(), 11, 31) : hoy;
}

/** ¿Firma el menor su propio consentimiento? (14 a 17 años el día de la firma). */
export function firmaMenor(nacimientoISO: string, hoy = new Date()): boolean {
  const e = edad(nacimientoISO, hoy);
  return e !== null && e >= EDAD_CONSENTIMIENTO_MENOR && e < 18;
}

/** Rama elegida fuera de su franja de edad (se avisa, pero se permite). */
export function ramaFueraDeEdad(nacimientoISO: string, ramaId: string, p: Parametros, hoy = new Date()): { rama: Rama; edad: number } | null {
  const rama = p.ramas.find((r) => r.id === ramaId);
  const e = edad(nacimientoISO, fechaReferencia(p, hoy));
  if (!rama || e === null || (e >= rama.edadMin && e <= rama.edadMax)) return null;
  return { rama, edad: e };
}

/** Ramas cuya franja de edad incluye la del menor. */
export function ramasPosibles(nacimientoISO: string, p: Parametros, hoy = new Date()): Rama[] {
  const e = edad(nacimientoISO, fechaReferencia(p, hoy));
  if (e === null) return [];
  return p.ramas.filter((r) => r.activa && e >= r.edadMin && e <= r.edadMax);
}

export const limpiar = (s: unknown): string =>
  String(s ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();

/* ---------------------------------------------------- DNI / NIE / NSS ... */

const LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';

export const normalizarDocumento = (s: string) => String(s || '').toUpperCase().replace(/[\s.\-]/g, '');

/** Valida DNI (12345678Z) o NIE (X1234567L). */
export function documentoValido(valor: string): boolean {
  const v = normalizarDocumento(valor);
  let m = /^(\d{8})([A-Z])$/.exec(v);
  if (m) return LETRAS_DNI[Number(m[1]) % 23] === m[2];
  m = /^([XYZ])(\d{7})([A-Z])$/.exec(v);
  if (m) {
    const num = Number(String('XYZ'.indexOf(m[1])) + m[2]);
    return LETRAS_DNI[num % 23] === m[3];
  }
  return false;
}

export const normalizarNSS = (s: string) => String(s || '').replace(/[\s/.\-]/g, '');

/** Número de afiliación a la Seguridad Social: 12 dígitos con control módulo 97. */
export function nssValido(valor: string): boolean {
  const v = normalizarNSS(valor);
  if (!/^\d{12}$/.test(v)) return false;
  const prov = Number(v.slice(0, 2));
  const num = Number(v.slice(2, 10));
  const control = Number(v.slice(10));
  const base = num < 10_000_000 ? prov * 10_000_000 + num : Number(v.slice(0, 10));
  return base % 97 === control;
}

export const normalizarTelefono = (s: string) => {
  let v = String(s || '').replace(/[\s().\-]/g, '');
  if (v.startsWith('00')) v = `+${v.slice(2)}`;
  return v;
};

/** Teléfonos españoles de 9 cifras (con o sin +34) o internacionales con prefijo. */
export function telefonoValido(valor: string, tipo: 'movil' | 'fijo' | 'cualquiera' = 'cualquiera'): boolean {
  const v = normalizarTelefono(valor);
  const nacional = /^(?:\+34)?([6789]\d{8})$/.exec(v);
  if (nacional) {
    const primero = nacional[1][0];
    if (tipo === 'movil') return primero === '6' || primero === '7';
    if (tipo === 'fijo') return primero === '8' || primero === '9';
    return true;
  }
  // Extranjeros: + prefijo y entre 8 y 15 cifras (E.164).
  return /^\+(?!34)\d{8,15}$/.test(v);
}

export const formatearTelefono = (valor: string) => {
  const v = normalizarTelefono(valor);
  const m = /^(?:\+34)?([6789]\d{8})$/.exec(v);
  if (!m) return v;
  const n = m[1];
  return `${n.slice(0, 3)} ${n.slice(3, 5)} ${n.slice(5, 7)} ${n.slice(7)}`;
};

export const emailValido = (s: string) =>
  /^[^\s@"'<>(),;:\\[\]]+@[^\s@"'<>(),;:\\[\]]+\.[A-Za-z]{2,}$/.test(String(s || '').trim()) && String(s).length <= 254;

export const PROVINCIAS: Record<string, string> = {
  '01': 'Álava', '02': 'Albacete', '03': 'Alicante', '04': 'Almería', '05': 'Ávila', '06': 'Badajoz',
  '07': 'Illes Balears', '08': 'Barcelona', '09': 'Burgos', '10': 'Cáceres', '11': 'Cádiz', '12': 'Castellón',
  '13': 'Ciudad Real', '14': 'Córdoba', '15': 'A Coruña', '16': 'Cuenca', '17': 'Girona', '18': 'Granada',
  '19': 'Guadalajara', '20': 'Gipuzkoa', '21': 'Huelva', '22': 'Huesca', '23': 'Jaén', '24': 'León',
  '25': 'Lleida', '26': 'La Rioja', '27': 'Lugo', '28': 'Madrid', '29': 'Málaga', '30': 'Murcia',
  '31': 'Navarra', '32': 'Ourense', '33': 'Asturias', '34': 'Palencia', '35': 'Las Palmas', '36': 'Pontevedra',
  '37': 'Salamanca', '38': 'Santa Cruz de Tenerife', '39': 'Cantabria', '40': 'Segovia', '41': 'Sevilla',
  '42': 'Soria', '43': 'Tarragona', '44': 'Teruel', '45': 'Toledo', '46': 'Valencia', '47': 'Valladolid',
  '48': 'Bizkaia', '49': 'Zamora', '50': 'Zaragoza', '51': 'Ceuta', '52': 'Melilla',
};

export const cpValido = (s: string) => /^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(String(s || '').trim());
export const provinciaDeCP = (s: string) => (cpValido(s) ? PROVINCIAS[String(s).trim().slice(0, 2)] : '');

/* ------------------------------------------------------------ Validación */

type Ctx = { e: Errores; prefijo: string };

function req(ctx: Ctx, campo: string, valor: string, mensaje = 'Este campo es obligatorio.') {
  if (!limpiar(valor)) ctx.e[`${ctx.prefijo}${campo}`] = mensaje;
}
function max(ctx: Ctx, campo: string, valor: string, n: number) {
  if (String(valor || '').length > n) ctx.e[`${ctx.prefijo}${campo}`] = `Máximo ${n} caracteres.`;
}
function set(ctx: Ctx, campo: string, mensaje: string) {
  if (!ctx.e[`${ctx.prefijo}${campo}`]) ctx.e[`${ctx.prefijo}${campo}`] = mensaje;
}

function validarDireccion(ctx: Ctx, d: { direccion: string; cp: string; localidad: string; provincia: string }) {
  req(ctx, 'direccion', d.direccion);
  max(ctx, 'direccion', d.direccion, LIMITES.medio);
  req(ctx, 'cp', d.cp);
  if (limpiar(d.cp) && !cpValido(d.cp)) set(ctx, 'cp', 'Código postal no válido (5 cifras).');
  req(ctx, 'localidad', d.localidad);
  max(ctx, 'localidad', d.localidad, LIMITES.corto);
  req(ctx, 'provincia', d.provincia);
  max(ctx, 'provincia', d.provincia, LIMITES.corto);
}

export function validarMenor(m: Menor, p: Parametros, hoy = new Date()): Errores {
  const ctx: Ctx = { e: {}, prefijo: 'menor.' };
  req(ctx, 'nombre', m.nombre);
  max(ctx, 'nombre', m.nombre, LIMITES.corto);
  req(ctx, 'apellidos', m.apellidos);
  max(ctx, 'apellidos', m.apellidos, LIMITES.corto);
  req(ctx, 'sexo', m.sexo, 'Elige una opción.');
  if (m.sexo && !p.sexos.includes(m.sexo)) set(ctx, 'sexo', 'Elige una opción de la lista.');

  const nac = parseFecha(m.fechaNacimiento);
  if (!m.fechaNacimiento) set(ctx, 'fechaNacimiento', 'Indica la fecha de nacimiento.');
  else if (!nac) set(ctx, 'fechaNacimiento', 'Fecha no válida.');
  else if (nac > hoy) set(ctx, 'fechaNacimiento', 'La fecha no puede ser futura.');

  const edadHoy = nac ? edad(m.fechaNacimiento, hoy) : null;
  if (edadHoy !== null && edadHoy >= 18) {
    set(ctx, 'fechaNacimiento', 'Este formulario es solo para menores de edad.');
  }

  // Rama: la edad solo orienta (el formulario la recomienda); la decide la familia con el grupo.
  if (!m.rama) set(ctx, 'rama', 'Elige la rama.');
  else if (!p.ramas.some((r) => r.id === m.rama && r.activa)) set(ctx, 'rama', 'Elige una rama de la lista.');

  // DNI: obligatorio a partir de la edad configurada (14 por defecto).
  const dniObligatorio = edadHoy !== null && edadHoy >= p.edadDniObligatorio;
  if (limpiar(m.dni)) {
    if (!documentoValido(m.dni)) set(ctx, 'dni', 'DNI/NIE no válido. Revisa números y letra.');
  } else if (dniObligatorio) {
    set(ctx, 'dni', `El DNI es obligatorio a partir de los ${p.edadDniObligatorio} años.`);
  }

  validarDireccion(ctx, m);

  if (limpiar(m.telefonoFijo) && !telefonoValido(m.telefonoFijo, 'cualquiera')) set(ctx, 'telefonoFijo', 'Teléfono no válido.');
  if (limpiar(m.movil) && !telefonoValido(m.movil, 'cualquiera')) set(ctx, 'movil', 'Móvil no válido.');
  if (limpiar(m.nss) && !nssValido(m.nss)) set(ctx, 'nss', 'Nº de la Seguridad Social no válido (12 cifras).');
  if (limpiar(m.email)) {
    if (!emailValido(m.email)) set(ctx, 'email', 'Correo no válido.');
  } else if (nac && firmaMenor(m.fechaNacimiento, hoy)) {
    set(ctx, 'email', `A partir de los ${EDAD_CONSENTIMIENTO_MENOR} años firma su propio consentimiento: indica su correo y le enviaremos un enlace.`);
  }

  const ingreso = parseFecha(m.fechaIngreso);
  if (!m.fechaIngreso) set(ctx, 'fechaIngreso', 'Indica la fecha de ingreso.');
  else if (!ingreso) set(ctx, 'fechaIngreso', 'Fecha no válida.');
  else {
    const limite = new Date(hoy.getFullYear() + 1, hoy.getMonth(), hoy.getDate());
    if (ingreso > limite) set(ctx, 'fechaIngreso', 'La fecha está demasiado lejos.');
    if (nac && ingreso < nac) set(ctx, 'fechaIngreso', 'No puede ser anterior al nacimiento.');
  }
  return ctx.e;
}

export function validarTutores(i: Pick<Inscripcion, 'tutores' | 'firmante' | 'menor'> & { custodiaCompartida?: boolean }, hoy = new Date()): Errores {
  const e: Errores = {};
  const presentes = i.tutores.filter((t) => t.presente).length;
  if (!presentes) e['tutores'] = 'Indica al menos un padre, madre o tutor/a.';
  if (!i.tutores[i.firmante]?.presente) e['firmante'] = 'Quien firma tiene que ser uno de los tutores indicados.';
  const custodia = Boolean(i.custodiaCompartida);
  if (custodia && presentes < 2) e['custodiaCompartida'] = 'Con custodia compartida firman los dos: incluye los datos de ambos tutores.';

  i.tutores.forEach((t, idx) => {
    if (!t.presente) return;
    // Con custodia compartida firman los dos: el otro tutor también necesita DNI y correo.
    const principal = idx === i.firmante;
    const firma = principal || custodia;
    const ctx: Ctx = { e, prefijo: `tutores.${idx}.` };
    req(ctx, 'nombre', t.nombre);
    max(ctx, 'nombre', t.nombre, LIMITES.corto);
    req(ctx, 'apellidos', t.apellidos);
    max(ctx, 'apellidos', t.apellidos, LIMITES.corto);

    if (limpiar(t.dni)) {
      if (!documentoValido(t.dni)) set(ctx, 'dni', 'DNI/NIE no válido. Revisa números y letra.');
    } else if (firma) set(ctx, 'dni', principal ? 'El DNI/NIE de quien firma es obligatorio.' : 'Con custodia compartida también firma: su DNI/NIE es obligatorio.');

    if (t.fechaNacimiento) {
      const n = parseFecha(t.fechaNacimiento);
      const a = edad(t.fechaNacimiento, hoy);
      if (!n) set(ctx, 'fechaNacimiento', 'Fecha no válida.');
      else if (a !== null && a < 18) set(ctx, 'fechaNacimiento', 'Tiene que ser mayor de edad.');
      else if (a !== null && a > 110) set(ctx, 'fechaNacimiento', 'Revisa el año.');
    } else if (principal) set(ctx, 'fechaNacimiento', 'Indica tu fecha de nacimiento.');

    if (!t.mismaDireccion) validarDireccion(ctx, t);
    max(ctx, 'profesion', t.profesion, LIMITES.corto);

    if (limpiar(t.movil)) {
      if (!telefonoValido(t.movil, 'cualquiera')) set(ctx, 'movil', 'Móvil no válido.');
    } else if (principal) set(ctx, 'movil', 'Indica un móvil de contacto.');
    if (limpiar(t.telefonoFijo) && !telefonoValido(t.telefonoFijo, 'cualquiera')) set(ctx, 'telefonoFijo', 'Teléfono no válido.');

    if (limpiar(t.email)) {
      if (!emailValido(t.email)) set(ctx, 'email', 'Correo no válido.');
    } else if (principal) set(ctx, 'email', 'Indica tu correo: recibirás aquí una copia firmada.');
    else if (firma) set(ctx, 'email', 'Indica su correo: le enviaremos un enlace para que firme.');
  });

  // Cada firmante necesita su propio correo: el enlace de firma es personal.
  const correo = (s: string) => limpiar(s).toLowerCase();
  const otro = i.firmante === 0 ? 1 : 0;
  if (custodia && i.tutores[otro].presente && correo(i.tutores[otro].email) && correo(i.tutores[otro].email) === correo(i.tutores[i.firmante].email)) {
    e[`tutores.${otro}.email`] = 'Tiene que ser un correo distinto del de quien firma: le enviaremos su propio enlace.';
  }
  if (firmaMenor(i.menor.fechaNacimiento, hoy) && correo(i.menor.email)) {
    i.tutores.forEach((t, idx) => {
      if (t.presente && correo(t.email) === correo(i.menor.email) && !e[`tutores.${idx}.email`]) {
        e[`tutores.${idx}.email`] = 'Es el mismo correo que el del menor: cada uno necesita el suyo para firmar.';
      }
    });
  }

  // Al menos un teléfono para emergencias.
  if (presentes && !i.tutores.some((t) => t.presente && limpiar(t.movil))) {
    e['tutores'] = e['tutores'] || 'Indica al menos un móvil de contacto.';
  }
  return e;
}

export function validarSalud(s: Salud): Errores {
  const ctx: Ctx = { e: {}, prefijo: 'salud.' };
  if (limpiar(s.peso)) {
    const n = Number(String(s.peso).replace(',', '.'));
    if (!Number.isFinite(n) || n < 5 || n > 200) set(ctx, 'peso', 'Indica el peso en kg (entre 5 y 200).');
  }
  for (const k of ['enfermedades', 'alergias', 'problemasLeves', 'atencionEspecial', 'observaciones'] as const) {
    max(ctx, k, s[k], LIMITES.largo);
  }
  max(ctx, 'grupoSanguineo', s.grupoSanguineo, 20);
  return ctx.e;
}

export function validarAutorizaciones(a: Autorizaciones): Errores {
  const e: Errores = {};
  if (!a.declaracion) e['autorizaciones.declaracion'] = 'Tienes que aceptar la declaración para continuar.';
  if (!a.informado) e['autorizaciones.informado'] = 'Tienes que confirmar que has leído la información sobre protección de datos.';
  for (const k of ['mensajeriaAdulto', 'mensajeriaMenor', 'imagenes'] as const) {
    if (a[k] !== 'si' && a[k] !== 'no') e[`autorizaciones.${k}`] = 'Elige «Sí» o «No».';
  }
  return e;
}

export function validarAutorizacionesMenor(a: AutorizacionesMenor): Errores {
  const e: Errores = {};
  for (const k of ['mensajeria', 'imagenes'] as const) if (a[k] !== 'si' && a[k] !== 'no') e[k] = 'Elige «Sí» o «No».';
  if (!a.informado) e['informado'] = 'Tienes que confirmar que has leído la información sobre protección de datos.';
  return e;
}

export function validarInscripcion(i: Inscripcion, p: Parametros, hoy = new Date()): Errores {
  return {
    ...validarMenor(i.menor, p, hoy),
    ...validarTutores(i, hoy),
    ...validarSalud(i.salud),
    ...validarAutorizaciones(i.autorizaciones),
  };
}

/* ---------------------------------------------------------- Normalización */

const str = (v: unknown, n: number) => limpiar(v).slice(0, n);
const txt = (v: unknown, n: number) =>
  String(v ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, n);
const siNo = (v: unknown): SiNo => (v === 'si' || v === 'no' ? v : '');

function normTutor(t: Partial<Tutor> | undefined, menor: Menor): Tutor {
  const presente = Boolean(t?.presente);
  if (!presente) return tutorVacio(false);
  const misma = t?.mismaDireccion !== false;
  return {
    presente,
    nombre: str(t?.nombre, LIMITES.corto),
    apellidos: str(t?.apellidos, LIMITES.corto),
    fechaNacimiento: str(t?.fechaNacimiento, 10),
    dni: normalizarDocumento(str(t?.dni, 20)),
    mismaDireccion: misma,
    direccion: misma ? menor.direccion : str(t?.direccion, LIMITES.medio),
    cp: misma ? menor.cp : str(t?.cp, 5),
    localidad: misma ? menor.localidad : str(t?.localidad, LIMITES.corto),
    provincia: misma ? menor.provincia : str(t?.provincia, LIMITES.corto),
    profesion: str(t?.profesion, LIMITES.corto),
    telefonoFijo: normalizarTelefono(str(t?.telefonoFijo, 20)),
    movil: normalizarTelefono(str(t?.movil, 20)),
    email: str(t?.email, 254).toLowerCase(),
  };
}

/** Convierte cualquier entrada en una inscripción con forma válida (sin validar reglas). */
export function normalizarInscripcion(raw: unknown): Inscripcion {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Inscripcion>;
  const m = (r.menor || {}) as Partial<Menor>;
  const menor: Menor = {
    nombre: str(m.nombre, LIMITES.corto),
    apellidos: str(m.apellidos, LIMITES.corto),
    sexo: str(m.sexo, 40),
    fechaNacimiento: str(m.fechaNacimiento, 10),
    dni: normalizarDocumento(str(m.dni, 20)),
    rama: str(m.rama, 40),
    direccion: str(m.direccion, LIMITES.medio),
    cp: str(m.cp, 5),
    localidad: str(m.localidad, LIMITES.corto),
    provincia: str(m.provincia, LIMITES.corto),
    telefonoFijo: normalizarTelefono(str(m.telefonoFijo, 20)),
    movil: normalizarTelefono(str(m.movil, 20)),
    nss: normalizarNSS(str(m.nss, 20)),
    email: str(m.email, 254).toLowerCase(),
    fechaIngreso: str(m.fechaIngreso, 10),
  };
  const tutores = Array.isArray(r.tutores) ? r.tutores : [];
  const s = (r.salud || {}) as Partial<Salud>;
  return {
    menor,
    tutores: [normTutor(tutores[0], menor), normTutor(tutores[1], menor)],
    salud: {
      peso: str(s.peso, 10),
      grupoSanguineo: str(s.grupoSanguineo, 20),
      enfermedades: txt(s.enfermedades, LIMITES.largo),
      alergias: txt(s.alergias, LIMITES.largo),
      problemasLeves: txt(s.problemasLeves, LIMITES.largo),
      atencionEspecial: txt(s.atencionEspecial, LIMITES.largo),
      observaciones: txt(s.observaciones, LIMITES.largo),
    },
    autorizaciones: normalizarAutorizaciones(r.autorizaciones),
    firmante: r.firmante === 1 ? 1 : 0,
    custodiaCompartida: r.custodiaCompartida === true,
  };
}

export function normalizarAutorizaciones(raw: unknown): Autorizaciones {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Partial<Autorizaciones>;
  return {
    declaracion: a.declaracion === true,
    urgenciaMedica: a.urgenciaMedica === true,
    medicacion: a.medicacion === true,
    mensajeriaAdulto: siNo(a.mensajeriaAdulto),
    mensajeriaMenor: siNo(a.mensajeriaMenor),
    imagenes: siNo(a.imagenes),
    informado: a.informado === true,
  };
}

export function normalizarAutorizacionesMenor(raw: unknown): AutorizacionesMenor {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Partial<AutorizacionesMenor>;
  return { mensajeria: siNo(a.mensajeria), imagenes: siNo(a.imagenes), informado: a.informado === true };
}

/** Normaliza y valida los parámetros que edita la administración. */
export function normalizarParametros(raw: unknown): Parametros {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Parametros>;
  const lista = (v: unknown, def: string[]) =>
    Array.isArray(v) ? [...new Set(v.map((x) => limpiar(x).slice(0, 40)).filter(Boolean))].slice(0, 30) : def;
  const ramas = Array.isArray(r.ramas)
    ? r.ramas
        .map((x) => ({
          id: limpiar(x?.id || x?.nombre)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 40),
          nombre: limpiar(x?.nombre).slice(0, 40),
          edadMin: Math.max(0, Math.min(25, Math.trunc(Number(x?.edadMin)) || 0)),
          edadMax: Math.max(0, Math.min(25, Math.trunc(Number(x?.edadMax)) || 0)),
          activa: x?.activa !== false,
        }))
        .filter((x) => x.id && x.nombre)
        .slice(0, 12)
    : PARAMETROS_POR_DEFECTO.ramas;
  return {
    ramas,
    sexos: lista(r.sexos, PARAMETROS_POR_DEFECTO.sexos),
    gruposSanguineos: lista(r.gruposSanguineos, PARAMETROS_POR_DEFECTO.gruposSanguineos),
    edadReferencia: r.edadReferencia === 'fin_anio' ? 'fin_anio' : 'hoy',
    edadDniObligatorio: Math.max(0, Math.min(18, Math.trunc(Number(r.edadDniObligatorio ?? 14)) || 14)),
    ronda: limpiar(r.ronda).slice(0, 20),
  };
}

/* ===================================================================
 * Inscripción de personas adultas: responsables, colaboradores y rutas
 * =================================================================== */

export type TipoAdulto = 'responsables' | 'colaboradores' | 'rutas';
export type TipoInscripcion = 'menores' | TipoAdulto;
export type TipoDocumento = 'cns' | 'entorno' | 'titulo';

export const TIPOS_ADULTO: TipoAdulto[] = ['responsables', 'colaboradores', 'rutas'];
export const TIPOS_INSCRIPCION: TipoInscripcion[] = ['menores', ...TIPOS_ADULTO];

export const TIPOS: Record<TipoInscripcion, { nombre: string; singular: string; documentosObligatorios: boolean }> = {
  menores: { nombre: 'Menores', singular: 'Menor', documentosObligatorios: false },
  responsables: { nombre: 'Responsables', singular: 'Responsable', documentosObligatorios: true },
  colaboradores: { nombre: 'Colaboradores', singular: 'Colaborador/a', documentosObligatorios: false },
  rutas: { nombre: 'Rutas', singular: 'Ruta', documentosObligatorios: true },
};

export const esTipoAdulto = (t: unknown): t is TipoAdulto => TIPOS_ADULTO.includes(t as TipoAdulto);

/** «Rama» de quien no está en ninguna rama concreta (equipo de grupo, kraal…). */
export const RAMA_EQUIPO = { id: 'equipo', nombre: 'Equipo de grupo' } as const;
export const RAMA_RUTAS = { id: 'rutas', nombre: 'Rutas' } as const;

export const DOCUMENTOS = {
  /** Tamaño máximo de cada PDF. */
  maxMB: 10,
  maxTitulos: 5,
  nombres: {
    cns: 'Certificado de Delitos de Naturaleza Sexual (CNS)',
    entorno: 'Título de Entorno Seguro',
    titulo: 'Titulación',
  } as Record<TipoDocumento, string>,
  /** Sugerencias para el tipo de titulación (se admite cualquier otra). */
  titulos: ['MATL (Monitor/a de Actividades de Tiempo Libre)', 'DATL (Director/a de Actividades de Tiempo Libre)', 'Manipulador/a de alimentos', 'Primeros auxilios', 'Socorrismo'],
} as const;

export interface Adulto {
  nombre: string;
  apellidos: string;
  sexo: string;
  fechaNacimiento: string;
  dni: string;
  /** Id de la rama, `equipo` o vacío (colaboradores). En rutas siempre `rutas`. */
  rama: string;
  /** Cargo o función (no se usa en rutas). */
  cargo: string;
  direccion: string;
  cp: string;
  localidad: string;
  provincia: string;
  telefonoFijo: string;
  movil: string;
  nss: string;
  email: string;
  fechaIngreso: string;
}

export interface CompromisosAdulto {
  /** Pág. 1: los datos son ciertos y asume la participación. */
  declaracion: boolean;
  urgenciaMedica: boolean;
  medicacion: boolean;
  /** Pág. 2: grupos de mensajería. */
  mensajeria: SiNo;
  /** Pág. 3: imágenes. */
  imagenes: SiNo;
  /** Pág. 3: información RGPD. */
  informado: boolean;
  /** Acuerdo de confidencialidad y deber de secreto. */
  confidencialidad: boolean;
  /** Compromiso de incorporación (voluntariado). */
  incorporacion: boolean;
  /** Anexo 3.2: compromiso de protección a la infancia y código de conducta. */
  proteccionInfancia: boolean;
  /** Declaración jurada de no tener antecedentes penales (DJP). */
  djp: boolean;
  /** Responsables y rutas: confidencialidad de los usuarios («Ratifico lo expuesto»). */
  confidencialidadUsuarios: boolean;
}

export interface DocumentoAdjunto {
  tipo: TipoDocumento;
  /** Solo titulaciones: qué título es (MATL, DATL…). */
  descripcion: string;
  /** Nombre original del archivo (solo informativo). */
  nombre: string;
  size: number;
  /** SHA-256 en hexadecimal calculado en el navegador: el servidor lo comprueba. */
  sha256: string;
}

export interface InscripcionAdulto {
  tipo: TipoAdulto;
  persona: Adulto;
  salud: Salud;
  compromisos: CompromisosAdulto;
  documentos: DocumentoAdjunto[];
}

export const adultoVacio = (hoy = hoyISO()): Adulto => ({
  nombre: '',
  apellidos: '',
  sexo: '',
  fechaNacimiento: '',
  dni: '',
  rama: '',
  cargo: '',
  direccion: '',
  cp: '',
  localidad: '',
  provincia: '',
  telefonoFijo: '',
  movil: '',
  nss: '',
  email: '',
  fechaIngreso: hoy,
});

export const inscripcionAdultoVacia = (tipo: TipoAdulto, hoy = hoyISO()): InscripcionAdulto => ({
  tipo,
  persona: { ...adultoVacio(hoy), rama: tipo === 'rutas' ? RAMA_RUTAS.id : '' },
  salud: inscripcionVacia(hoy).salud,
  compromisos: {
    declaracion: false,
    urgenciaMedica: false,
    medicacion: false,
    mensajeria: '',
    imagenes: '',
    informado: false,
    confidencialidad: false,
    incorporacion: false,
    proteccionInfancia: false,
    djp: false,
    confidencialidadUsuarios: false,
  },
  documentos: [],
});

/** Ramas que puede elegir una persona adulta. */
export function ramasAdulto(tipo: TipoAdulto, p: Parametros): { id: string; nombre: string }[] {
  if (tipo === 'rutas') return [RAMA_RUTAS];
  return [...p.ramas.filter((r) => r.activa).map((r) => ({ id: r.id, nombre: r.nombre })), RAMA_EQUIPO];
}

export const nombreRamaAdulto = (tipo: TipoAdulto, rama: string, p: Parametros) =>
  ramasAdulto(tipo, p).find((r) => r.id === rama)?.nombre || '';

/** ¿Pide el compromiso de confidencialidad de los usuarios (págs. 18-19)? */
export const pideConfidencialidadUsuarios = (tipo: TipoAdulto) => tipo !== 'colaboradores';

export function validarAdulto(a: Adulto, tipo: TipoAdulto, p: Parametros, hoy = new Date()): Errores {
  const ctx: Ctx = { e: {}, prefijo: 'persona.' };
  req(ctx, 'nombre', a.nombre);
  max(ctx, 'nombre', a.nombre, LIMITES.corto);
  req(ctx, 'apellidos', a.apellidos);
  max(ctx, 'apellidos', a.apellidos, LIMITES.corto);
  req(ctx, 'sexo', a.sexo, 'Elige una opción.');
  if (a.sexo && !p.sexos.includes(a.sexo)) set(ctx, 'sexo', 'Elige una opción de la lista.');

  const nac = parseFecha(a.fechaNacimiento);
  const e = nac ? edad(a.fechaNacimiento, hoy) : null;
  if (!a.fechaNacimiento) set(ctx, 'fechaNacimiento', 'Indica tu fecha de nacimiento.');
  else if (!nac) set(ctx, 'fechaNacimiento', 'Fecha no válida.');
  else if (e !== null && e < 18) set(ctx, 'fechaNacimiento', 'Este formulario es para mayores de edad.');
  else if (e !== null && e > 110) set(ctx, 'fechaNacimiento', 'Revisa el año.');

  req(ctx, 'dni', a.dni, 'El DNI/NIE es obligatorio.');
  if (limpiar(a.dni) && !documentoValido(a.dni)) set(ctx, 'dni', 'DNI/NIE no válido. Revisa números y letra.');

  const ramas = ramasAdulto(tipo, p);
  if (tipo === 'responsables') {
    if (!a.rama) set(ctx, 'rama', 'Elige la rama o «Equipo de grupo».');
    else if (!ramas.some((r) => r.id === a.rama)) set(ctx, 'rama', 'Elige una opción de la lista.');
  } else if (tipo === 'colaboradores') {
    if (a.rama && !ramas.some((r) => r.id === a.rama)) set(ctx, 'rama', 'Elige una opción de la lista.');
  }
  if (tipo !== 'rutas') req(ctx, 'cargo', a.cargo, tipo === 'colaboradores' ? 'Indica tu función en el grupo.' : 'Indica tu cargo en el grupo.');
  max(ctx, 'cargo', a.cargo, LIMITES.corto);

  validarDireccion(ctx, a);

  req(ctx, 'movil', a.movil, 'Indica un móvil de contacto.');
  if (limpiar(a.movil) && !telefonoValido(a.movil, 'cualquiera')) set(ctx, 'movil', 'Móvil no válido.');
  if (limpiar(a.telefonoFijo) && !telefonoValido(a.telefonoFijo, 'cualquiera')) set(ctx, 'telefonoFijo', 'Teléfono no válido.');
  if (limpiar(a.nss) && !nssValido(a.nss)) set(ctx, 'nss', 'Nº de la Seguridad Social no válido (12 cifras).');
  req(ctx, 'email', a.email, 'Indica tu correo: recibirás aquí una copia firmada.');
  if (limpiar(a.email) && !emailValido(a.email)) set(ctx, 'email', 'Correo no válido.');

  const ingreso = parseFecha(a.fechaIngreso);
  if (!a.fechaIngreso) set(ctx, 'fechaIngreso', 'Indica la fecha de ingreso.');
  else if (!ingreso) set(ctx, 'fechaIngreso', 'Fecha no válida.');
  else {
    const limite = new Date(hoy.getFullYear() + 1, hoy.getMonth(), hoy.getDate());
    if (ingreso > limite) set(ctx, 'fechaIngreso', 'La fecha está demasiado lejos.');
    if (nac && ingreso < nac) set(ctx, 'fechaIngreso', 'No puede ser anterior al nacimiento.');
  }
  return ctx.e;
}

export function validarCompromisos(c: CompromisosAdulto, tipo: TipoAdulto): Errores {
  const e: Errores = {};
  const p = 'compromisos.';
  if (!c.declaracion) e[`${p}declaracion`] = 'Tienes que aceptar la declaración para continuar.';
  if (!c.informado) e[`${p}informado`] = 'Tienes que confirmar que has leído la información sobre protección de datos.';
  for (const k of ['mensajeria', 'imagenes'] as const) {
    if (c[k] !== 'si' && c[k] !== 'no') e[`${p}${k}`] = 'Elige «Sí» o «No».';
  }
  if (!c.confidencialidad) e[`${p}confidencialidad`] = 'Tienes que aceptar el acuerdo de confidencialidad.';
  if (!c.incorporacion) e[`${p}incorporacion`] = 'Tienes que aceptar el compromiso de incorporación.';
  if (!c.proteccionInfancia) e[`${p}proteccionInfancia`] = 'Tienes que aceptar el compromiso de protección a la infancia.';
  if (!c.djp) e[`${p}djp`] = 'Tienes que firmar la declaración responsable de no tener antecedentes penales.';
  if (pideConfidencialidadUsuarios(tipo) && !c.confidencialidadUsuarios) {
    e[`${p}confidencialidadUsuarios`] = 'Tienes que ratificar el compromiso de confidencialidad de los usuarios.';
  }
  return e;
}

export const esNombrePdf = (s: string) => /\.pdf$/i.test(String(s || ''));

export function validarDocumentos(docs: DocumentoAdjunto[], tipo: TipoAdulto): Errores {
  const e: Errores = {};
  const maxBytes = DOCUMENTOS.maxMB * 1024 * 1024;
  docs.forEach((d, i) => {
    const k = `documentos.${i}`;
    if (!d.size || d.size > maxBytes) e[k] = `Cada documento puede ocupar como máximo ${DOCUMENTOS.maxMB} MB.`;
    else if (!esNombrePdf(d.nombre)) e[k] = 'Los documentos tienen que ser PDF.';
    else if (!/^[a-f0-9]{64}$/.test(d.sha256)) e[k] = 'No se ha podido leer el archivo. Vuelve a seleccionarlo.';
    else if (d.tipo === 'titulo' && !limpiar(d.descripcion)) e[k] = 'Indica qué titulación es.';
  });
  const n = (t: TipoDocumento) => docs.filter((d) => d.tipo === t).length;
  if (TIPOS[tipo].documentosObligatorios) {
    if (!n('cns')) e['documentos.cns'] = 'Adjunta el Certificado de Delitos de Naturaleza Sexual (PDF).';
    if (!n('entorno')) e['documentos.entorno'] = 'Adjunta el título de Entorno Seguro (PDF).';
  }
  if (n('cns') > 1) e['documentos.cns'] = 'Adjunta un solo certificado.';
  if (n('entorno') > 1) e['documentos.entorno'] = 'Adjunta un solo título de Entorno Seguro.';
  if (n('titulo') > DOCUMENTOS.maxTitulos) e['documentos.titulo'] = `Como máximo ${DOCUMENTOS.maxTitulos} titulaciones.`;
  const hashes = docs.map((d) => d.sha256);
  if (new Set(hashes).size !== hashes.length) e['documentos'] = 'Has adjuntado el mismo archivo dos veces.';
  return e;
}

export function validarInscripcionAdulto(i: InscripcionAdulto, p: Parametros, hoy = new Date()): Errores {
  return {
    ...validarAdulto(i.persona, i.tipo, p, hoy),
    ...validarSalud(i.salud),
    ...validarCompromisos(i.compromisos, i.tipo),
    ...validarDocumentos(i.documentos, i.tipo),
  };
}

export function normalizarInscripcionAdulto(raw: unknown, tipo: TipoAdulto): InscripcionAdulto {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<InscripcionAdulto>;
  const a = (r.persona || {}) as Partial<Adulto>;
  const c = (r.compromisos || {}) as Partial<CompromisosAdulto>;
  const salud = normalizarInscripcion({ salud: r.salud }).salud;
  const docs = Array.isArray(r.documentos) ? r.documentos.slice(0, 2 + DOCUMENTOS.maxTitulos + 1) : [];
  return {
    tipo,
    persona: {
      nombre: str(a.nombre, LIMITES.corto),
      apellidos: str(a.apellidos, LIMITES.corto),
      sexo: str(a.sexo, 40),
      fechaNacimiento: str(a.fechaNacimiento, 10),
      dni: normalizarDocumento(str(a.dni, 20)),
      rama: tipo === 'rutas' ? RAMA_RUTAS.id : str(a.rama, 40),
      cargo: tipo === 'rutas' ? '' : str(a.cargo, LIMITES.corto),
      direccion: str(a.direccion, LIMITES.medio),
      cp: str(a.cp, 5),
      localidad: str(a.localidad, LIMITES.corto),
      provincia: str(a.provincia, LIMITES.corto),
      telefonoFijo: normalizarTelefono(str(a.telefonoFijo, 20)),
      movil: normalizarTelefono(str(a.movil, 20)),
      nss: normalizarNSS(str(a.nss, 20)),
      email: str(a.email, 254).toLowerCase(),
      fechaIngreso: str(a.fechaIngreso, 10),
    },
    salud,
    compromisos: {
      declaracion: c.declaracion === true,
      urgenciaMedica: c.urgenciaMedica === true,
      medicacion: c.medicacion === true,
      mensajeria: siNo(c.mensajeria),
      imagenes: siNo(c.imagenes),
      informado: c.informado === true,
      confidencialidad: c.confidencialidad === true,
      incorporacion: c.incorporacion === true,
      proteccionInfancia: c.proteccionInfancia === true,
      djp: c.djp === true,
      confidencialidadUsuarios: pideConfidencialidadUsuarios(tipo) && c.confidencialidadUsuarios === true,
    },
    documentos: docs.map((d) => {
      const x = (d && typeof d === 'object' ? d : {}) as Partial<DocumentoAdjunto>;
      const t: TipoDocumento = x.tipo === 'cns' || x.tipo === 'entorno' ? x.tipo : 'titulo';
      return {
        tipo: t,
        descripcion: t === 'titulo' ? str(x.descripcion, 60) : '',
        nombre: str(x.nombre, 120),
        size: Math.max(0, Math.trunc(Number(x.size)) || 0),
        sha256: String(x.sha256 ?? '').toLowerCase().replace(/[^a-f0-9]/g, '').slice(0, 64),
      };
    }),
  };
}

/* ---------------------------------------------- Representante de la entidad */

/** Datos de quien firma en nombre de la Delegación (los configura la administración). */
export interface Entidad {
  /** Nombre y apellidos del representante (delegado/a). */
  representante: string;
  dni: string;
  /** Cargo: «Delegado/a», «Representante», «Director/a»… */
  cargo: string;
  /** Localidad donde se firman los documentos («En ____, a … de … de 20…»). */
  localidadFirma: string;
  /** Nombre corto de la entidad para la DJP («entregada a la Asociación/Delegación …»). */
  nombreCorto: string;
}

export const ENTIDAD_POR_DEFECTO: Entidad = {
  representante: '',
  dni: '',
  cargo: 'Delegado/a',
  localidadFirma: 'Jerez de la Frontera',
  nombreCorto: 'Delegación MSC Jerez',
};

export function normalizarEntidad(raw: unknown): Entidad {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Entidad>;
  return {
    representante: str(r.representante, LIMITES.corto),
    dni: normalizarDocumento(str(r.dni, 20)),
    cargo: str(r.cargo, 40) || ENTIDAD_POR_DEFECTO.cargo,
    localidadFirma: str(r.localidadFirma, 60) || ENTIDAD_POR_DEFECTO.localidadFirma,
    nombreCorto: str(r.nombreCorto, 60) || ENTIDAD_POR_DEFECTO.nombreCorto,
  };
}

export function validarEntidad(e: Entidad): Errores {
  const out: Errores = {};
  if (limpiar(e.dni) && !documentoValido(e.dni)) out['dni'] = 'DNI/NIE no válido.';
  return out;
}

/* ------------------------------------------------- Inscripción en papel */

/**
 * Inscripción de menores rellenada y firmada en papel que el grupo sube desde su panel: una foto
 * por página de la plantilla (y anexos opcionales). Solo se piden los datos para la carpeta de Drive.
 */
export interface InscripcionPapel {
  nombre: string;
  apellidos: string;
  rama: string;
  fechaFirma: string; // AAAA-MM-DD
  /** El grupo confirma que el papel está completo y firmado por quien corresponde. */
  confirmado: boolean;
}

export const PAPEL = {
  /** Páginas de la plantilla de menores: una foto por página. */
  paginas: 5,
  maxAnexos: 3,
  /** Total de la subida (el gateway admite 3 MB por petición): el navegador comprime hasta caber. */
  maxTotalMB: 2.6,
  /** Cada foto ya comprimida. */
  maxFotoMB: 2,
  /** Antigüedad máxima de la firma en papel. */
  maxDiasFirma: 400,
} as const;

export const inscripcionPapelVacia = (hoy = hoyISO()): InscripcionPapel => ({ nombre: '', apellidos: '', rama: '', fechaFirma: hoy, confirmado: false });

export function normalizarInscripcionPapel(raw: unknown): InscripcionPapel {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<InscripcionPapel>;
  return {
    nombre: str(r.nombre, LIMITES.corto),
    apellidos: str(r.apellidos, LIMITES.corto),
    rama: str(r.rama, 40),
    fechaFirma: str(r.fechaFirma, 10),
    confirmado: r.confirmado === true,
  };
}

export function validarInscripcionPapel(d: InscripcionPapel, p: Parametros, hoy = new Date()): Errores {
  const e: Errores = {};
  if (!d.nombre) e['nombre'] = 'Indica el nombre del menor.';
  if (!d.apellidos) e['apellidos'] = 'Indica los apellidos.';
  if (!d.rama) e['rama'] = 'Elige la rama.';
  else if (!p.ramas.some((r) => r.id === d.rama && r.activa)) e['rama'] = 'Elige una rama de la lista.';
  const f = parseFecha(d.fechaFirma);
  if (!d.fechaFirma) e['fechaFirma'] = 'Indica la fecha en que se firmó el papel.';
  else if (!f) e['fechaFirma'] = 'Fecha no válida.';
  else if (d.fechaFirma > hoyISO(hoy)) e['fechaFirma'] = 'No puede ser posterior a hoy.';
  else if ((hoy.getTime() - f.getTime()) / 86400_000 > PAPEL.maxDiasFirma) e['fechaFirma'] = 'La firma es demasiado antigua: pide a la familia que firme una inscripción nueva.';
  if (!d.confirmado) e['confirmado'] = 'Confirma que el papel está completo y firmado.';
  return e;
}

/* ------------------------------------------------- Campamentos */

/**
 * Solicitud de campamento de un grupo. El jefe/a de grupo firma la solicitud y las declaraciones de
 * tenencia y de autorización; los datos del cuadro de asistencia van en la misma solicitud y salen en
 * un PDF aparte. El nombre y el DNI del jefe/a son los configurados en el grupo: aquí se vuelve a
 * escribir el DNI, que tiene que coincidir.
 */
export const TIPOS_CAMPAMENTO = { verano: 'Verano', navidad: 'Navidad', semana_santa: 'Semana Santa' } as const;
export type TipoCampamento = keyof typeof TIPOS_CAMPAMENTO;

export const CAMPAMENTO = {
  maxDias: 31,
  maxResponsables: 40,
  maxMarchas: 10,
  maxAdjuntos: 6,
  /** Programaciones del campamento (obligatorias): las revisa animación pedagógica. */
  minProgramaciones: 1,
  maxProgramaciones: 5,
  /** Cada adjunto o programación (PDF o imagen): permisos del IAJ, croquis… */
  maxAdjuntoMB: 10,
  maxTexto: 4000,
  /** Validez del enlace de firma del delegado/a. */
  diasEnlace: 30,
  /** Titulaciones sugeridas (se puede escribir otra). «Sin titulación» cuenta como no titulado. */
  titulaciones: ['DATL', 'MATL', 'Sin titulación'],
  /** Titulación de los responsables del cuadro de asistencia: una de estas o ninguna (en blanco en el PDF). */
  titulacionesAsistente: ['MATL', 'DATL'],
} as const;

export interface PersonaCampamento {
  nombre: string;
  dni: string;
  titulacion: string;
}
export interface ResponsableCampamento {
  nombre: string;
  titulacion: string;
  rama: string;
  /** Días que asiste (AAAA-MM-DD). */
  dias: string[];
  /** Va en el autobús (solo si hay autobuses). */
  autobus: boolean;
}
export interface MarchaCampamento {
  rama: string;
  desde: string;
  hasta: string;
  pernocta: boolean;
}
export interface Campamento {
  tipo: TipoCampamento;
  nombre: string;
  lugar: string;
  localidad: string;
  provincia: string;
  desde: string;
  hasta: string;
  responsable: PersonaCampamento;
  subresponsable: PersonaCampamento;
  /** Jefe/a de grupo: DNI escrito al firmar (tiene que coincidir con el del grupo) y titulación. */
  jefe: { dni: string; titulacion: string };
  /**
   * ¿El jefe/a de grupo asiste al campamento completo? Si no, las dos declaraciones las firma también el
   * responsable de la actividad: le llega un enlace a su correo personal (`correoResponsable`).
   */
  jefeAsiste: boolean;
  correoResponsable: string;
  responsables: ResponsableCampamento[];
  /** Participantes por rama (nombre de la rama → número). */
  ninos: Record<string, number>;
  rutasServicio: number;
  cocina: number;
  raid: boolean;
  raidAutorizaciones: boolean;
  hayMarchas: boolean;
  marchas: MarchaCampamento[];
  autobuses: number;
  tituladosBus: number;
  objetivos: { pais: string; responsabilidad: string; fe: string };
  actividades: string;
  horario: string;
  itinerarios: string;
  instalaciones: string;
  acceso: string;
  lugarFirma: string;
  /** Acepta el contenido de las dos declaraciones responsables. */
  declaraciones: boolean;
}

/** Ramas de los participantes en el cuadro: las de menores activas y Rutas. */
export const ramasCampamento = (p: Parametros): string[] => [...p.ramas.filter((r) => r.activa).map((r) => r.nombre), 'Rutas'];
/** A qué puede ir cada responsable: una rama, Rutas o el grupo en general. */
export const destinosResponsable = (p: Parametros): string[] => [...ramasCampamento(p), 'Grupo'];

const persona = (): PersonaCampamento => ({ nombre: '', dni: '', titulacion: '' });
export const campamentoVacio = (p: Parametros, lugarFirma = ''): Campamento => ({
  tipo: 'verano',
  nombre: '',
  lugar: '',
  localidad: '',
  provincia: '',
  desde: '',
  hasta: '',
  responsable: persona(),
  subresponsable: persona(),
  jefe: { dni: '', titulacion: '' },
  jefeAsiste: true,
  correoResponsable: '',
  responsables: [{ nombre: '', titulacion: '', rama: '', dias: [], autobus: false }],
  ninos: Object.fromEntries(ramasCampamento(p).map((r) => [r, 0])),
  rutasServicio: 0,
  cocina: 0,
  raid: false,
  raidAutorizaciones: false,
  hayMarchas: false,
  marchas: [],
  autobuses: 0,
  tituladosBus: 0,
  objetivos: { pais: '', responsabilidad: '', fe: '' },
  actividades: '',
  horario: '',
  itinerarios: '',
  instalaciones: '',
  acceso: '',
  lugarFirma,
  declaraciones: false,
});

/** Días del campamento (AAAA-MM-DD), como mucho CAMPAMENTO.maxDias. */
export function diasDeCampamento(desde: string, hasta: string): string[] {
  const a = parseFecha(desde);
  const b = parseFecha(hasta);
  if (!a || !b || b < a) return [];
  const out: string[] = [];
  for (const d = new Date(a); d <= b && out.length < CAMPAMENTO.maxDias; d.setDate(d.getDate() + 1)) out.push(hoyISO(d));
  return out;
}

const esTitulado = (t: string) => Boolean(limpiar(t)) && !/^sin\b/i.test(limpiar(t));

/** Recuentos del cuadro (los mismos en la web, en los PDF y en el servidor). */
export function totalesCampamento(c: Campamento) {
  const ninos = Object.values(c.ninos).reduce((s, n) => s + (Number(n) || 0), 0);
  const responsables = c.responsables.length;
  const titulados = c.responsables.filter((r) => esTitulado(r.titulacion)).length;
  return { ninos, responsables, titulados, sinTitulacion: responsables - titulados, total: ninos + responsables + c.rutasServicio + c.cocina };
}

const entero = (v: unknown, max: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
};
const personaN = (raw: unknown): PersonaCampamento => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<PersonaCampamento>;
  return { nombre: str(r.nombre, LIMITES.corto), dni: normalizarDocumento(str(r.dni, 20)), titulacion: str(r.titulacion, 40) };
};
const fecha = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : '');

export function normalizarCampamento(raw: unknown, p: Parametros): Campamento {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Campamento, unknown>>;
  const o = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const ramas = ramasCampamento(p);
  const ninosRaw = o(r.ninos);
  const tipo = String(r.tipo) in TIPOS_CAMPAMENTO ? (String(r.tipo) as TipoCampamento) : 'verano';
  const hayMarchas = r.hayMarchas === true;
  const autobuses = entero(r.autobuses, 20);
  const responsables = (Array.isArray(r.responsables) ? r.responsables : []).slice(0, CAMPAMENTO.maxResponsables).map((x) => {
    const y = o(x);
    const t = str(y.titulacion, 40).toUpperCase();
    return {
      nombre: str(y.nombre, LIMITES.corto),
      titulacion: (CAMPAMENTO.titulacionesAsistente as readonly string[]).includes(t) ? t : '',
      rama: str(y.rama, 40),
      dias: [...new Set((Array.isArray(y.dias) ? y.dias : []).map(fecha).filter(Boolean))].sort().slice(0, CAMPAMENTO.maxDias),
      autobus: autobuses > 0 && y.autobus === true,
    };
  });
  return {
    tipo,
    nombre: str(r.nombre, LIMITES.corto),
    lugar: str(r.lugar, LIMITES.medio),
    localidad: str(r.localidad, LIMITES.corto),
    provincia: str(r.provincia, LIMITES.corto),
    desde: fecha(r.desde),
    hasta: fecha(r.hasta),
    responsable: personaN(r.responsable),
    subresponsable: personaN(r.subresponsable),
    jefe: { dni: normalizarDocumento(str(o(r.jefe).dni, 20)), titulacion: str(o(r.jefe).titulacion, 40) },
    jefeAsiste: r.jefeAsiste !== false,
    correoResponsable: r.jefeAsiste === false ? str(r.correoResponsable, LIMITES.medio).toLowerCase() : '',
    responsables,
    ninos: Object.fromEntries(ramas.map((x) => [x, entero(ninosRaw[x], 999)])),
    rutasServicio: entero(r.rutasServicio, 999),
    cocina: entero(r.cocina, 99),
    raid: r.raid === true,
    raidAutorizaciones: r.raid === true && r.raidAutorizaciones === true,
    hayMarchas,
    marchas: hayMarchas
      ? (Array.isArray(r.marchas) ? r.marchas : []).slice(0, CAMPAMENTO.maxMarchas).map((x) => {
          const y = o(x);
          return { rama: str(y.rama, 40), desde: fecha(y.desde), hasta: fecha(y.hasta), pernocta: y.pernocta === true };
        })
      : [],
    autobuses,
    // Se calcula: responsables marcados en el autobús que tienen titulación.
    tituladosBus: responsables.filter((x) => x.autobus && esTitulado(x.titulacion)).length,
    objetivos: { pais: txt(o(r.objetivos).pais, CAMPAMENTO.maxTexto), responsabilidad: txt(o(r.objetivos).responsabilidad, CAMPAMENTO.maxTexto), fe: txt(o(r.objetivos).fe, CAMPAMENTO.maxTexto) },
    actividades: txt(r.actividades, CAMPAMENTO.maxTexto),
    horario: txt(r.horario, CAMPAMENTO.maxTexto),
    itinerarios: txt(r.itinerarios, CAMPAMENTO.maxTexto),
    instalaciones: txt(r.instalaciones, CAMPAMENTO.maxTexto),
    acceso: txt(r.acceso, CAMPAMENTO.maxTexto),
    lugarFirma: str(r.lugarFirma, LIMITES.corto),
    declaraciones: r.declaraciones === true,
  };
}

/**
 * Errores por campo (claves con puntos: «responsable.dni», «responsables.2.dias»…).
 * `jefeDni`: el DNI del jefe/a configurado en el grupo (vacío si falta).
 */
export function validarCampamento(c: Campamento, p: Parametros, jefeDni: string, { firma = true } = {}): Errores {
  const e: Errores = {};
  const need = (k: string, v: string, m = 'Este campo es obligatorio.') => {
    if (!limpiar(v)) e[k] = m;
  };
  need('nombre', c.nombre, 'Ponle un nombre al campamento (se usa para la carpeta).');
  need('lugar', c.lugar, 'Indica el lugar.');
  need('localidad', c.localidad);
  need('provincia', c.provincia);
  if (!c.desde) e['desde'] = 'Indica el primer día.';
  if (!c.hasta) e['hasta'] = 'Indica el último día.';
  const dias = diasDeCampamento(c.desde, c.hasta);
  if (c.desde && c.hasta) {
    if (c.hasta < c.desde) e['hasta'] = 'Tiene que ser posterior al primer día.';
    else if ((parseFecha(c.hasta)!.getTime() - parseFecha(c.desde)!.getTime()) / 86400_000 >= CAMPAMENTO.maxDias) e['hasta'] = `Como máximo ${CAMPAMENTO.maxDias} días.`;
  }
  for (const k of ['responsable', 'subresponsable'] as const) {
    need(`${k}.nombre`, c[k].nombre);
    if (!c[k].dni) e[`${k}.dni`] = 'Indica el DNI/NIE.';
    else if (!documentoValido(c[k].dni)) e[`${k}.dni`] = 'DNI/NIE no válido.';
    need(`${k}.titulacion`, c[k].titulacion, 'Indica la titulación.');
  }
  need('jefe.titulacion', c.jefe.titulacion, 'Indica la titulación.');
  if (!c.jefeAsiste) {
    if (!c.correoResponsable) e['correoResponsable'] = 'Escribe el correo personal del responsable de la actividad.';
    else if (!emailValido(c.correoResponsable)) e['correoResponsable'] = 'Correo no válido.';
  }

  if (!c.responsables.length) e['responsables'] = 'Añade al menos un responsable.';
  const destinos = destinosResponsable(p);
  c.responsables.forEach((r, i) => {
    need(`responsables.${i}.nombre`, r.nombre, 'Nombre y apellidos.');
    if (!r.rama) e[`responsables.${i}.rama`] = 'Elige a qué rama va.';
    else if (!destinos.includes(r.rama)) e[`responsables.${i}.rama`] = 'Elige una opción de la lista.';
    if (dias.length && !r.dias.some((d) => dias.includes(d))) e[`responsables.${i}.dias`] = 'Marca los días que asiste.';
  });
  if (totalesCampamento(c).ninos < 1) e['ninos'] = 'Indica cuántos participantes van por rama.';
  if (c.hayMarchas) {
    if (!c.marchas.length) e['marchas'] = 'Añade las marchas o marca que no hay.';
    c.marchas.forEach((m, i) => {
      if (!m.rama) e[`marchas.${i}.rama`] = 'Elige la rama.';
      if (!m.desde || !dias.includes(m.desde)) e[`marchas.${i}.desde`] = 'Un día del campamento.';
      if (!m.hasta || !dias.includes(m.hasta)) e[`marchas.${i}.hasta`] = 'Un día del campamento.';
      else if (m.desde && m.hasta < m.desde) e[`marchas.${i}.hasta`] = 'No puede ser anterior.';
    });
  }
  if (c.autobuses > 0) {
    const enBus = c.responsables.filter((r) => r.autobus);
    if (!enBus.length) e['tituladosBus'] = 'Marca qué responsables van en el autobús.';
    else if (!enBus.some((r) => esTitulado(r.titulacion))) e['tituladosBus'] = 'En el autobús tiene que ir al menos un responsable con titulación (MATL o DATL).';
  }
  need('objetivos.pais', c.objetivos.pais);
  need('objetivos.responsabilidad', c.objetivos.responsabilidad);
  need('objetivos.fe', c.objetivos.fe);
  need('actividades', c.actividades);
  need('horario', c.horario);
  need('instalaciones', c.instalaciones);
  need('acceso', c.acceso, 'Explica cómo se llega al lugar.');
  if (firma) {
    need('lugarFirma', c.lugarFirma, 'Indica dónde firmas.');
    if (!limpiar(jefeDni)) e['jefe.dni'] = 'El grupo no tiene configurado el DNI del jefe/a de grupo: añádelo en «Datos del grupo».';
    else if (!c.jefe.dni) e['jefe.dni'] = 'Escribe tu DNI/NIE.';
    else if (normalizarDocumento(c.jefe.dni) !== normalizarDocumento(jefeDni)) e['jefe.dni'] = 'No coincide con el DNI del jefe/a de grupo configurado en el grupo.';
    if (!c.declaraciones) e['declaraciones'] = 'Tienes que aceptar las dos declaraciones para firmarlas.';
  }
  return e;
}

/**
 * Fecha de corte de la documentación en las declaraciones responsables («Documentación al corriente
 * a la fecha de 30 de junio…»), por tipo de campamento: una para la declaración de tenencia (cuentas
 * del grupo) y otra para la de autorización (cuentas y secretaría). La configuran gestores y administración.
 */
export const MESES_DOC = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;
export interface DiaMes {
  dia: number;
  /** 1 a 12. */
  mes: number;
}
export type DocFechaCorte = 'tenencia' | 'autorizacion';
export type FechasDocumentacion = Record<TipoCampamento, Record<DocFechaCorte, DiaMes>>;

const corte = (dia: number, mes: number): Record<DocFechaCorte, DiaMes> => ({ tenencia: { dia, mes }, autorizacion: { dia, mes } });
export const FECHAS_DOC_DEFECTO: FechasDocumentacion = { verano: corte(30, 6), navidad: corte(30, 6), semana_santa: corte(30, 6) };

const DIAS_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** «30 de junio». */
export const textoDiaMes = (f: DiaMes) => `${f.dia} de ${MESES_DOC[f.mes - 1]}`;

/** Normaliza (y corrige días imposibles: 31 de abril → 30 de abril); lo que falte, por defecto. */
export function normalizarFechasDoc(raw: unknown): FechasDocumentacion {
  const o = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const out = {} as FechasDocumentacion;
  for (const tipo of Object.keys(TIPOS_CAMPAMENTO) as TipoCampamento[]) {
    out[tipo] = { ...FECHAS_DOC_DEFECTO[tipo] };
    for (const doc of ['tenencia', 'autorizacion'] as DocFechaCorte[]) {
      const f = o(o(o(raw)[tipo])[doc]);
      const def = FECHAS_DOC_DEFECTO[tipo][doc];
      const mes = Math.floor(Number(f.mes));
      const m = mes >= 1 && mes <= 12 ? mes : def.mes;
      const dia = Math.floor(Number(f.dia));
      out[tipo][doc] = { mes: m, dia: dia >= 1 ? Math.min(dia, DIAS_MES[m - 1]) : def.dia };
    }
  }
  return out;
}
