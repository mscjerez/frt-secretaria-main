import type { Entidad, FechasDocumentacion, Parametros, TipoCampamento, TipoInscripcion } from '../../shared/validation.ts';

export class ApiError extends Error {
  status: number;
  code: string;
  data: Record<string, unknown> | null;
  constructor(status: number, message: string, code: string, data: Record<string, unknown> | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

/**
 * URL de la API (VITE_API_URL). En el código las rutas se escriben como las sirve la API: /api/…
 *  - Vacía: mismo origen (en desarrollo Vite hace de proxy de /api).
 *  - Solo origen (http://192.168.1.34:8090): se le añade la ruta tal cual → origen + /api/…
 *  - Con ruta (https://api.mscjerez.es/v1/scr, detrás del gateway): esa ruta sustituye a /api →
 *    https://api.mscjerez.es/v1/scr/public/…; el gateway la reescribe a /api/public/….
 */
export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const API_HAS_PREFIX = /^https?:\/\/[^/]+\/./.test(API_URL) || API_URL.startsWith('/');
export const apiUrl = (path: string) => (API_HAS_PREFIX ? `${API_URL}${path.replace(/^\/api(?=\/|$)/, '')}` : `${API_URL}${path}`);

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(apiUrl(url), {
      method,
      credentials: 'include', // la cookie de sesión viaja también si la API está en otro dominio
      headers: body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'No hay conexión con el servidor. Comprueba la red e inténtalo de nuevo.', 'network');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.error ?? 'Algo ha fallado. Inténtalo de nuevo.', data?.code ?? 'error', data);
  }
  return data as T;
}

export const api = {
  get: <T>(url: string) => request<T>('GET', url),
  post: <T>(url: string, body: unknown = {}) => request<T>('POST', url, body),
  put: <T>(url: string, body: unknown = {}) => request<T>('PUT', url, body),
  del: <T>(url: string) => request<T>('DELETE', url),
};

export const base64ToBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/* ---------- Tipos ---------- */

/** gestor = secretaría (OK a los papeles); animacion = animación pedagógica (OK a las programaciones). */
export type Role = 'admin' | 'group' | 'gestor' | 'animacion';

export interface Me {
  id: number;
  email: string;
  name: string;
  role: Role;
  groupId: number | null;
  groupName: string | null;
}

export interface GroupLink {
  url: string;
  active: boolean;
  rotatedAt: string;
}

export interface Group {
  id: number;
  name: string;
  sede: string;
  email: string;
  active: boolean;
  /** Un enlace por tipo de inscripción. */
  links: Record<TipoInscripcion, GroupLink>;
  linkActive: boolean;
  linkUrl: string;
  linkRotatedAt: string;
  driveConfigured: boolean;
  driveId?: string;
  jefeNombre?: string;
  jefeDni?: string;
  users?: number;
  submissions?: number;
  lastSubmissionAt?: string | null;
}

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
  groupId: number | null;
  groupName: string | null;
  active: boolean;
  hasPassword: boolean;
  totpEnabled: boolean;
  lastLoginAt: string | null;
}

export interface Submission {
  id: string;
  groupId: number | null;
  groupName: string;
  kind: TipoInscripcion;
  rama: string;
  ronda: string;
  signedAt: string;
  submittedAt: string;
  finalSha256: string;
  driveLink: string | null;
  drivePath: string | null;
  attachments: number;
  mailFamily: string | null;
  mailGroup: string | null;
  /** Segundas firmas (menor de 14+ / otro tutor): documento aparte que remite a la inscripción. */
  parentId: string | null;
  signerRole: 'principal' | 'tutor' | 'menor';
  /** 'papel': subida por el grupo con fotos de cada página. */
  origen: 'online' | 'papel';
  /** Estado de las firmas que faltan en una inscripción de menores (solo en el panel del grupo). */
  firmas?: FirmaEstado[];
}

export interface FirmaEstado {
  rol: 'menor' | 'tutor';
  estado: 'pendiente' | 'firmada' | 'caducada';
  firmadaEn: string | null;
  caducaEn: string;
  enviadaEn: string;
  envios: number;
  correo: 'enviado' | 'error';
  documentoId: string | null;
}

export interface General {
  rutaPorDefecto: string;
  nombreArchivo: string;
  mensajeInvitacion: string;
  mensajeInvitacionAdultos: string;
}

export interface AjustesCampamentos {
  ruta: string;
  correoSecretaria: string;
  correoAnimacion: string;
  correoDelegado: string;
  /** Se editan en el panel de campamentos (gestores y administración), no en Parámetros. */
  fechas?: FechasDocumentacion;
}

export interface Settings {
  parametros: Parametros;
  general: General;
  entidad: Entidad;
  campamentos: AjustesCampamentos;
  ronda: string;
}

/* ---------- Campamentos ---------- */

export type TipoDocCampamento = 'solicitud' | 'cuadro' | 'tenencia' | 'autorizacion' | 'tenencia_responsable' | 'autorizacion_responsable' | 'programacion' | 'adjunto' | 'permiso';
export type AreaRevision = 'secretaria' | 'animacion';
export type FaseCampamento = 'firma_responsable' | 'revision' | 'delegado';

export interface DocCampamento {
  id: number;
  version: number;
  tipo: TipoDocCampamento;
  nombre: string;
  mime: string;
  bytes: number;
  sha256: string;
  driveLink: string | null;
  creadoEn: string;
}

export interface CampamentoFila {
  id: string;
  groupId: number | null;
  groupName: string;
  tipo: TipoCampamento;
  nombre: string;
  lugar: string;
  provincia: string;
  desde: string;
  hasta: string;
  estado: 'pendiente' | 'firmada';
  version: number;
  presentadaEn: string;
  presentadaPor: string;
  /**
   * firma_responsable: falta la firma del responsable de la actividad (el jefe/a no asiste entero);
   * revision: secretaría y animación pedagógica revisan; delegado: con los dos OK, falta el permiso.
   */
  fase: FaseCampamento;
  /** OK de cada área en esta versión. */
  revision: Record<AreaRevision, { en: string; por: string } | null>;
  /** Enlace y firma del responsable de la actividad (si el jefe/a no asiste al campamento completo). */
  responsable: { firmadaEn: string | null; enviadoEn: string | null; envios: number; correo: string | null; caduca: string | null; caducado: boolean } | null;
  /** Devuelta con un comentario (sigue pendiente hasta que se vuelva a presentar). */
  devuelta: boolean;
  devueltaPor: AreaRevision | 'delegado' | null;
  devueltaEn: string | null;
  comentario: string | null;
  firmadaEn: string | null;
  firmadaPor: string | null;
  drivePath: string;
  driveFolderLink: string | null;
  /** Enlace de firma del delegado/a (solo pendientes sin devolver). */
  enlace: { caduca: string | null; caducado: boolean; enviadoEn: string | null; envios: number; correo: string } | null;
  documentos?: DocCampamento[];
}

export interface PublicInfo {
  kind: TipoInscripcion;
  group: { name: string; sede: string };
  parametros: Parametros;
  ronda: string;
  responsable: { nombre: string; cif: string; direccion: string; email: string };
  today: string;
}
