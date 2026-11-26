/**
 * Validaciones y modelo del formulario de inscripción de menores.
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
}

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
});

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

  // Rama según la edad.
  if (!m.rama) set(ctx, 'rama', 'Elige la rama.');
  else {
    const rama = p.ramas.find((r) => r.id === m.rama && r.activa);
    if (!rama) set(ctx, 'rama', 'Elige una rama de la lista.');
    else if (nac) {
      const e = edad(m.fechaNacimiento, fechaReferencia(p, hoy));
      if (e !== null && (e < rama.edadMin || e > rama.edadMax)) {
        const posibles = ramasPosibles(m.fechaNacimiento, p, hoy).map((r) => r.nombre);
        set(
          ctx,
          'rama',
          `${rama.nombre} es de ${rama.edadMin} a ${rama.edadMax} años y tiene ${e}.` +
            (posibles.length ? ` Le corresponde: ${posibles.join(' o ')}.` : ' No hay ninguna rama para esa edad.'),
        );
      }
    }
  }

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
  if (limpiar(m.email) && !emailValido(m.email)) set(ctx, 'email', 'Correo no válido.');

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

export function validarTutores(i: Pick<Inscripcion, 'tutores' | 'firmante' | 'menor'>, hoy = new Date()): Errores {
  const e: Errores = {};
  const presentes = i.tutores.filter((t) => t.presente).length;
  if (!presentes) e['tutores'] = 'Indica al menos un padre, madre o tutor/a.';
  if (!i.tutores[i.firmante]?.presente) e['firmante'] = 'Quien firma tiene que ser uno de los tutores indicados.';

  i.tutores.forEach((t, idx) => {
    if (!t.presente) return;
    const firma = idx === i.firmante;
    const ctx: Ctx = { e, prefijo: `tutores.${idx}.` };
    req(ctx, 'nombre', t.nombre);
    max(ctx, 'nombre', t.nombre, LIMITES.corto);
    req(ctx, 'apellidos', t.apellidos);
    max(ctx, 'apellidos', t.apellidos, LIMITES.corto);

    if (limpiar(t.dni)) {
      if (!documentoValido(t.dni)) set(ctx, 'dni', 'DNI/NIE no válido. Revisa números y letra.');
    } else if (firma) set(ctx, 'dni', 'El DNI/NIE de quien firma es obligatorio.');

    if (t.fechaNacimiento) {
      const n = parseFecha(t.fechaNacimiento);
      const a = edad(t.fechaNacimiento, hoy);
      if (!n) set(ctx, 'fechaNacimiento', 'Fecha no válida.');
      else if (a !== null && a < 18) set(ctx, 'fechaNacimiento', 'Tiene que ser mayor de edad.');
      else if (a !== null && a > 110) set(ctx, 'fechaNacimiento', 'Revisa el año.');
    } else if (firma) set(ctx, 'fechaNacimiento', 'Indica tu fecha de nacimiento.');

    if (!t.mismaDireccion) validarDireccion(ctx, t);
    max(ctx, 'profesion', t.profesion, LIMITES.corto);

    if (limpiar(t.movil)) {
      if (!telefonoValido(t.movil, 'cualquiera')) set(ctx, 'movil', 'Móvil no válido.');
    } else if (firma) set(ctx, 'movil', 'Indica un móvil de contacto.');
    if (limpiar(t.telefonoFijo) && !telefonoValido(t.telefonoFijo, 'cualquiera')) set(ctx, 'telefonoFijo', 'Teléfono no válido.');

    if (limpiar(t.email)) {
      if (!emailValido(t.email)) set(ctx, 'email', 'Correo no válido.');
    } else if (firma) set(ctx, 'email', 'Indica tu correo: recibirás aquí una copia firmada.');
  });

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
  const a = (r.autorizaciones || {}) as Partial<Autorizaciones>;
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
    autorizaciones: {
      declaracion: a.declaracion === true,
      urgenciaMedica: a.urgenciaMedica === true,
      medicacion: a.medicacion === true,
      mensajeriaAdulto: siNo(a.mensajeriaAdulto),
      mensajeriaMenor: siNo(a.mensajeriaMenor),
      imagenes: siNo(a.imagenes),
      informado: a.informado === true,
    },
    firmante: r.firmante === 1 ? 1 : 0,
  };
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
