/**
 * Solicitudes de campamento del grupo.
 *
 *  - Lista con el estado de cada una (pendiente de firma, devuelta con comentario, firmada) y sus documentos.
 *  - Formulario: datos del campamento, responsables de la actividad, cuadro de asistencia (participantes,
 *    responsables y días, marchas, raid, autobús), proyecto, programaciones (obligatorias, de 1 a 5: las
 *    revisa animación pedagógica), adjuntos opcionales y firma del jefe/a de grupo (solicitud y las dos
 *    declaraciones). Si el jefe/a no asiste al campamento completo, se indica el correo personal del
 *    responsable de la actividad: recibe un enlace para firmar también las dos declaraciones.
 *  - Después la revisan secretaría (papeles) y animación pedagógica (programaciones); con los dos OK,
 *    el delegado/a firma el permiso. Una devuelta se vuelve a presentar con los datos cargados.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CircleCheck,
  ClipboardList,
  ExternalLink,
  FileText,
  FolderOpen,
  Mail,
  MessageSquareWarning,
  Paperclip,
  PenLine,
  Plus,
  Route,
  Send,
  ShieldCheck,
  Tent,
  Trash2,
  Users,
} from 'lucide-react';
import {
  CAMPAMENTO,
  TIPOS_CAMPAMENTO,
  campamentoVacio,
  diasDeCampamento,
  totalesCampamento,
  validarCampamento,
  type Campamento,
  type Errores,
  type Parametros,
  type TipoCampamento,
} from '../../../shared/validation.ts';
import { api, ApiError, apiUrl, base64ToBytes, type CampamentoFila } from '../../lib/api';
import { fmtDateTime, fmtSize } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useSession } from '../../lib/session';
import { CheckCard, ChoiceGroup, Grid, Label, Section } from '../../components/form';
import { DocumentosCampamento, EstadoCampamento, NOMBRE_AREA, fechasCampamento, tipoCampamento } from '../../components/campamento';
import { PdfViewer } from '../../components/PdfViewer';
import { SignaturePad, type SignaturePadHandle } from '../../components/SignaturePad';
import { Badge, Button, Card, EmptyState, ErrorNote, IconButton, Input, PageHeader, Select, Spinner, Switch, Textarea, cx } from '../../components/ui';
import { toast } from '../../components/Toast';
import { Progress } from '../family/layout';
import { useGroupSelection } from './useGroupSelection';

interface Info {
  group: { name: string; jefeNombre: string | null; jefeConfigurado: boolean; drive: boolean };
  ramas: string[];
  destinos: string[];
  tipos: Record<TipoCampamento, string>;
  lugarFirma: string;
  campamentos: CampamentoFila[];
}
type Vista = { modo: 'lista' } | { modo: 'form'; campamentoId?: string; data?: Campamento; paso?: Paso; comentario?: string | null } | { modo: 'hecho'; res: Presentada };
interface Presentada {
  campamento: CampamentoFila;
  mail: { grupo: string; secretaria?: string; animacion?: string; responsable?: string };
}

const ACEPTA = 'application/pdf,image/jpeg,image/png';

/* ------------------------------------------------------------------ pasos */

type Paso = 'campamento' | 'responsables' | 'asistencia' | 'marchas' | 'proyecto' | 'revision' | 'firma';
const PASOS: { id: Paso; label: string; icon: typeof Tent }[] = [
  { id: 'campamento', label: 'Campamento', icon: Tent },
  { id: 'responsables', label: 'Responsables', icon: Users },
  { id: 'asistencia', label: 'Asistencia', icon: CalendarDays },
  { id: 'marchas', label: 'Marchas y transporte', icon: Route },
  { id: 'proyecto', label: 'Proyecto y programaciones', icon: ClipboardList },
  { id: 'revision', label: 'Revisión', icon: ShieldCheck },
  { id: 'firma', label: 'Firma', icon: PenLine },
];
const ORDEN = PASOS.map((x) => x.id);
const CAMPOS_PROYECTO = ['actividades', 'horario', 'itinerarios', 'instalaciones', 'acceso'];

/** En qué paso está cada campo (por la clave del error). */
function pasoDeError(k: string): Paso {
  if (['tipo', 'nombre', 'lugar', 'localidad', 'provincia', 'desde', 'hasta'].includes(k)) return 'campamento';
  if (k.startsWith('responsable.') || k.startsWith('subresponsable.') || k === 'jefe.titulacion' || k === 'correoResponsable') return 'responsables';
  if (k === 'ninos' || k === 'responsables' || k.startsWith('responsables.')) return 'asistencia';
  if (k.startsWith('marchas') || k === 'tituladosBus') return 'marchas';
  if (k.startsWith('objetivos.') || CAMPOS_PROYECTO.includes(k) || k === 'programaciones') return 'proyecto';
  return 'firma';
}

/*
 * Borrador en sessionStorage, como en las inscripciones: sobrevive a una recarga o a salir del
 * formulario, pero se borra al cerrar la pestaña (en un equipo compartido no quedan datos).
 * Uno por grupo para la solicitud nueva y otro por cada solicitud que se corrige.
 * Las programaciones, los adjuntos y la firma no se guardan.
 */
interface Borrador {
  data: Campamento;
  paso: Paso;
  comentario?: string | null;
  /** Correo personal del jefe/a (el código de verificación no se guarda: hay que pedirlo otra vez). */
  correoJefe?: string;
}
const claveBorrador = (groupId: number, campamentoId?: string) => `campamento:${groupId}:${campamentoId ?? 'nueva'}`;
function leerBorrador(groupId: number, campamentoId?: string): Borrador | null {
  try {
    const raw = sessionStorage.getItem(claveBorrador(groupId, campamentoId));
    if (!raw) return null;
    const b = JSON.parse(raw) as Borrador;
    if (!b?.data || typeof b.data !== 'object') return null;
    // A la firma no se vuelve directamente: la vista previa se genera de nuevo.
    const paso: Paso = b.paso === 'firma' ? 'revision' : ORDEN.includes(b.paso) ? b.paso : 'campamento';
    return { data: { ...b.data, declaraciones: false }, paso, comentario: b.comentario, correoJefe: typeof b.correoJefe === 'string' ? b.correoJefe : '' };
  } catch {
    return null;
  }
}
const borrarBorrador = (groupId: number, campamentoId?: string) => {
  try {
    sessionStorage.removeItem(claveBorrador(groupId, campamentoId));
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
};
const diaCorto = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' });

export default function CampamentosPage() {
  const { user } = useSession();
  const sel = useGroupSelection();
  return (
    <>
      <PageHeader
        title="Campamentos"
        subtitle="Presenta la solicitud de campamento: la plataforma genera la solicitud, el cuadro de asistencia y las declaraciones, los guarda en la unidad del grupo y, tras la revisión de secretaría y animación pedagógica, el delegado/a firma el permiso."
        actions={
          user?.role === 'admin' && sel.groups.length > 1 ? (
            <div className="w-full sm:w-72">
              <Select label={<span className="sr-only">Grupo</span>} value={sel.groupId ?? ''} onChange={(e) => sel.select(Number(e.target.value))}>
                {sel.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : undefined
        }
      />
      {sel.groupId ? <CampamentosGrupo key={sel.groupId} groupId={sel.groupId} /> : sel.loading ? <Spinner /> : <ErrorNote error={sel.error} />}
    </>
  );
}

function CampamentosGrupo({ groupId }: { groupId: number }) {
  const { data: info, error, reload, setData } = useApi<Info>(`/api/groups/${groupId}/campamentos`);
  const [vista, setVista] = useState<Vista>({ modo: 'lista' });
  const [cargando, setCargando] = useState<string | null>(null);
  // Solicitud nueva a medias (se vuelve a leer al volver a la lista).
  const [borradorNueva, setBorradorNueva] = useState(() => leerBorrador(groupId));

  if (error) return <ErrorNote error={error} />;
  if (!info) return <Spinner />;

  const volver = () => {
    setBorradorNueva(leerBorrador(groupId));
    setVista({ modo: 'lista' });
    void reload();
    window.scrollTo({ top: 0 });
  };

  /** Corregir una pendiente: se cargan sus datos (guardados cifrados mientras está pendiente). */
  const corregir = async (c: CampamentoFila) => {
    const b = leerBorrador(groupId, c.id);
    if (b) {
      setVista({ modo: 'form', campamentoId: c.id, data: b.data, paso: b.paso, comentario: c.comentario });
      window.scrollTo({ top: 0 });
      return;
    }
    setCargando(c.id);
    try {
      const r = await api.get<{ campamento: CampamentoFila; data: Campamento | null }>(`/api/groups/${groupId}/campamentos/${c.id}`);
      if (!r.data) throw new Error('Los datos de esta solicitud ya no están disponibles.');
      setVista({ modo: 'form', campamentoId: c.id, data: { ...r.data, declaraciones: false, jefe: { ...r.data.jefe, dni: '' } }, comentario: c.comentario });
      window.scrollTo({ top: 0 });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setCargando(null);
    }
  };

  if (vista.modo === 'form') {
    return (
      <CampamentoForm
        key={vista.campamentoId ?? 'nueva'}
        groupId={groupId}
        info={info}
        inicial={vista.data}
        pasoInicial={vista.paso}
        campamentoId={vista.campamentoId}
        comentario={vista.comentario}
        onCancel={volver}
        onDone={(res) => {
          borrarBorrador(groupId, vista.campamentoId);
          setVista({ modo: 'hecho', res });
        }}
      />
    );
  }
  if (vista.modo === 'hecho') return <Hecho res={vista.res} groupId={groupId} onBack={volver} />;

  const bloqueo = !info.group.jefeConfigurado
    ? 'Falta el nombre o el DNI del jefe/a de grupo en los datos del grupo: pide a secretaría que los configure. Se usan para firmar la solicitud y las declaraciones.'
    : !info.group.drive
      ? 'El grupo no tiene configurada la unidad compartida de Drive, donde se guardan los documentos. Pide a secretaría que la configure.'
      : null;

  return (
    <div className="flex flex-col gap-4">
      {bloqueo && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-warn-soft p-3.5 text-ui text-warn-fg">
          <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
          {bloqueo}
        </p>
      )}
      {borradorNueva ? (
        <div className="flex flex-col gap-3 rounded-xl bg-accent-soft p-3.5 sm:flex-row sm:items-center">
          <p className="flex-1 text-ui text-accent-fg">
            Tienes una solicitud a medias{borradorNueva.data.nombre ? <> («{borradorNueva.data.nombre}»)</> : null}. Se guarda en este navegador hasta que cierres la
            pestaña.
          </p>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                borrarBorrador(groupId);
                setBorradorNueva(null);
              }}
            >
              Descartar
            </Button>
            <Button variant="primary" disabled={Boolean(bloqueo)} onClick={() => setVista({ modo: 'form', data: borradorNueva.data, paso: borradorNueva.paso })}>
              Continuar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button variant="primary" icon={<Plus aria-hidden className="size-4" />} disabled={Boolean(bloqueo)} onClick={() => setVista({ modo: 'form' })}>
            Nueva solicitud
          </Button>
        </div>
      )}
      {info.campamentos.length === 0 ? (
        <EmptyState icon={<Tent />} title="Todavía no habéis presentado ninguna solicitud">
          Rellena la solicitud con los datos del campamento y del cuadro de asistencia. La firma el jefe/a de grupo.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {info.campamentos.map((c) => (
            <FilaCampamento
              key={c.id}
              c={c}
              groupId={groupId}
              cargando={cargando === c.id}
              onCorregir={() => corregir(c)}
              onCambio={(nuevo) => setData((d) => d && { ...d, campamentos: d.campamentos.map((x) => (x.id === nuevo.id ? { ...x, ...nuevo } : x)) })}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function FilaCampamento({
  c,
  groupId,
  cargando,
  onCorregir,
  onCambio,
}: {
  c: CampamentoFila;
  groupId: number;
  cargando: boolean;
  onCorregir: () => void;
  onCambio: (c: CampamentoFila) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const docs = useApi<{ campamento: CampamentoFila }>(abierto ? `/api/groups/${groupId}/campamentos/${c.id}` : null);
  const [reenviando, setReenviando] = useState(false);

  const reenviar = async () => {
    setReenviando(true);
    try {
      const r = await api.post<{ campamento: CampamentoFila; correo: string; a: 'responsable' | 'delegado' }>(`/api/groups/${groupId}/campamentos/${c.id}/reenviar`);
      onCambio(r.campamento);
      const quien = r.a === 'responsable' ? 'al responsable de la actividad' : 'al delegado/a';
      toast(r.correo === 'enviado' ? `Enlace reenviado ${quien}.` : `No se ha podido enviar el enlace (${r.correo}).`, r.correo === 'enviado' ? undefined : 'error');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setReenviando(false);
    }
  };

  return (
    <Card as="li" className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-title font-semibold">{c.nombre}</p>
          <p className="text-ui text-fg-2">
            {tipoCampamento(c)} · {fechasCampamento(c.desde, c.hasta)} · {c.lugar} ({c.provincia})
          </p>
        </div>
        <EstadoCampamento c={c} />
      </div>

      {c.devuelta && (
        <div className="flex flex-col gap-2 rounded-xl bg-warn-soft p-3.5 text-warn-fg">
          <p className="flex items-center gap-2 text-ui font-semibold">
            <MessageSquareWarning aria-hidden className="size-5" /> Devuelta por {NOMBRE_AREA[c.devueltaPor ?? 'delegado'].toLowerCase()} el {fmtDateTime(c.devueltaEn)}: hay que corregirla
          </p>
          <p className="text-ui whitespace-pre-line">{c.comentario}</p>
          <Button className="self-start" variant="primary" loading={cargando} onClick={onCorregir}>
            Corregir y volver a presentar
          </Button>
        </div>
      )}

      {c.estado === 'pendiente' && !c.devuelta && <p className="rounded-xl bg-surface-2 p-3 text-ui text-fg-2">{PASO_GRUPO[c.fase](c)}</p>}

      <p className="text-caption text-fg-3">
        {c.version > 1 ? `Presentada ${c.version} veces; la última` : 'Presentada'} el {fmtDateTime(c.presentadaEn)} por {c.presentadaPor}
        {c.estado === 'firmada' && <> · Permiso firmado el {fmtDateTime(c.firmadaEn)} por {c.firmadaPor}</>}
        {c.enlace && (
          <>
            {' '}
            · Enlace al delegado/a {c.enlace.correo === 'enviado' ? `enviado el ${fmtDateTime(c.enlace.enviadoEn)}` : `sin enviar (${c.enlace.correo})`}
            {c.enlace.caducado ? ', caducado' : `, válido hasta el ${fmtDateTime(c.enlace.caduca)}`}
          </>
        )}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" icon={<FileText aria-hidden className="size-4" />} onClick={() => setAbierto((a) => !a)} aria-expanded={abierto}>
          {abierto ? 'Ocultar documentos' : 'Documentos'}
        </Button>
        {c.driveFolderLink && (
          <a
            href={c.driveFolderLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-ui font-medium text-fg-2 hover:bg-surface-2"
          >
            <FolderOpen aria-hidden className="size-4" /> Carpeta en Drive
          </a>
        )}
        {c.estado === 'pendiente' && !c.devuelta && (
          <>
            {c.fase !== 'revision' && (
              <Button size="sm" variant="ghost" icon={<Send aria-hidden className="size-4" />} loading={reenviando} onClick={reenviar}>
                {c.fase === 'firma_responsable' ? 'Reenviar enlace al responsable' : 'Reenviar enlace al delegado/a'}
              </Button>
            )}
            <Button size="sm" variant="ghost" loading={cargando} onClick={onCorregir}>
              Corregir y volver a presentar
            </Button>
          </>
        )}
      </div>
      {abierto &&
        (docs.error ? (
          <ErrorNote error={docs.error} />
        ) : docs.data ? (
          <DocumentosCampamento docs={docs.data.campamento.documentos ?? []} base={`/api/groups/${groupId}/campamentos/${c.id}/documentos`} />
        ) : (
          <Spinner />
        ))}
    </Card>
  );
}

/** En qué punto está una solicitud pendiente, contado al grupo. */
const PASO_GRUPO: Record<CampamentoFila['fase'], (c: CampamentoFila) => string> = {
  firma_responsable: (c) =>
    c.responsable?.caducado || c.responsable?.correo !== 'enviado'
      ? 'Falta la firma del responsable de la actividad, pero su enlace ha caducado o no le ha llegado: reenvíaselo.'
      : 'Falta que el responsable de la actividad firme las dos declaraciones con el enlace que le ha llegado a su correo.',
  revision: (c) =>
    `En revisión: ${c.revision?.secretaria ? 'secretaría ya ha dado el OK a la documentación' : 'secretaría revisa la documentación'}; ${
      c.revision?.animacion ? 'animación pedagógica ya ha dado el OK a las programaciones' : 'animación pedagógica revisa las programaciones'
    }.`,
  delegado: () => 'Secretaría y animación pedagógica han dado el OK. Falta la firma del permiso por el delegado/a.',
};

const ESTADO_CORREO: Record<string, string> = { enviado: 'enviado', error: 'no se ha podido enviar', 'sin correo configurado': 'sin correo configurado' };

function Hecho({ res, groupId, onBack }: { res: Presentada; groupId: number; onBack: () => void }) {
  const c = res.campamento;
  const filas = (
    [
      ['Grupo (copia)', res.mail.grupo],
      ['Responsable de la actividad (enlace para firmar)', res.mail.responsable],
      ['Secretaría (revisión de la documentación)', res.mail.secretaria],
      ['Animación pedagógica (revisión de las programaciones)', res.mail.animacion],
    ] as [string, string | undefined][]
  ).filter((f): f is [string, string] => Boolean(f[1]));
  return (
    <Card className="flex flex-col gap-4 p-6 sm:p-8">
      <div className="flex flex-col items-center gap-2 text-center">
        <CircleCheck aria-hidden className="size-14 text-yes" />
        <h2 className="text-heading font-bold">Solicitud presentada</h2>
        <p className="max-w-lg text-body text-fg-2">
          Los documentos están en la carpeta <strong>{c.drivePath}</strong> de la unidad del grupo.{' '}
          {c.fase === 'firma_responsable' ? 'Primero firmará el responsable de la actividad; después, ' : 'Ahora '}
          secretaría revisará la documentación y animación pedagógica las programaciones. Con los dos OK, el delegado/a firmará el permiso y os llegará por correo. Si falta
          algo, os la devolverán con un comentario.
        </p>
      </div>
      <ul className="flex flex-col gap-1 rounded-xl bg-surface-2 p-3 text-ui">
        {filas.map(([k, v]) => (
          <li key={k} className="flex justify-between gap-3">
            <span>{k}</span>
            <Badge tone={v === 'enviado' ? 'yes' : 'warn'}>{ESTADO_CORREO[v] ?? v}</Badge>
          </li>
        ))}
      </ul>
      <DocumentosCampamento docs={c.documentos ?? []} base={`/api/groups/${groupId}/campamentos/${c.id}/documentos`} />
      <div className="flex flex-wrap justify-center gap-2">
        {c.driveFolderLink && (
          <a href={c.driveFolderLink} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-ui font-medium text-fg-2 hover:bg-surface-2">
            <ExternalLink aria-hidden className="size-4" /> Abrir la carpeta en Drive
          </a>
        )}
        <Button variant="primary" onClick={onBack}>
          Volver a los campamentos
        </Button>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ formulario */

function CampamentoForm({
  groupId,
  info,
  inicial,
  pasoInicial,
  campamentoId,
  comentario,
  onCancel,
  onDone,
}: {
  groupId: number;
  info: Info;
  inicial?: Campamento;
  pasoInicial?: Paso;
  campamentoId?: string;
  comentario?: string | null;
  onCancel: () => void;
  onDone: (r: Presentada) => void;
}) {
  // Parámetros mínimos para las funciones compartidas: las ramas activas vienen ya resueltas de la API.
  const p = useMemo(() => ({ ramas: info.ramas.filter((r) => r !== 'Rutas').map((nombre) => ({ id: nombre, nombre, edadMin: 0, edadMax: 0, activa: true })) }) as unknown as Parametros, [info.ramas]);
  const [c, setC] = useState<Campamento>(() => {
    const base = campamentoVacio(p, info.lugarFirma);
    return inicial ? { ...base, ...inicial, ninos: { ...base.ninos, ...inicial.ninos } } : base;
  });
  const [paso, setPaso] = useState<Paso>(pasoInicial ?? 'campamento');
  const [errors, setErrors] = useState<Errores>({});
  const [adjuntos, setAdjuntos] = useState<File[]>([]);
  const [programaciones, setProgramaciones] = useState<File[]>([]);
  const [firmaVacia, setFirmaVacia] = useState(true);
  const [preview, setPreview] = useState<Uint8Array | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const pad = useRef<SignaturePadHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const progInput = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  // Correo personal del jefe/a de grupo, verificado con un código (como en las inscripciones).
  const [correoJefe, setCorreoJefe] = useState(() => leerBorrador(groupId, campamentoId)?.correoJefe ?? '');
  const [verificacion, setVerificacion] = useState<{ email: string; token: string } | null>(null);
  const correoNorm = correoJefe.trim().toLowerCase();
  const correoVerificado = verificacion?.email === correoNorm;

  // Borrador: cada cambio se guarda (sin la firma ni los archivos).
  useEffect(() => {
    try {
      sessionStorage.setItem(claveBorrador(groupId, campamentoId), JSON.stringify({ data: c, paso, comentario, correoJefe } satisfies Borrador));
    } catch {
      /* modo privado o sin espacio: no pasa nada */
    }
  }, [c, paso, groupId, campamentoId, comentario, correoJefe]);

  // Aviso al cerrar la pestaña con la solicitud a medias (el borrador se perdería).
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, []);

  // Cualquier cambio invalida la vista previa.
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    setPreview(null);
  }, [c]);

  const dias = diasDeCampamento(c.desde, c.hasta);
  const t = totalesCampamento(c);
  const set = <K extends keyof Campamento>(k: K, v: Campamento[K]) => setC((x) => ({ ...x, [k]: v }));
  const err = (k: string) => errors[k] ?? null;
  const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

  const ir = (x: Paso) => {
    setPaso(x);
    setError(null);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  /** Errores de los datos (sin la firma); cada clave es de un paso (pasoDeError). */
  const erroresDatos = useCallback(() => validarCampamento(c, p, '', { firma: false }), [c, p]);
  const delPaso = (e: Errores, x: Paso) => Object.fromEntries(Object.entries(e).filter(([k]) => pasoDeError(k) === x));

  /** Marca los errores, lleva al paso del primero y al campo. */
  const irAlError = (e: Errores) => {
    setErrors(e);
    const k = Object.keys(e)[0];
    const destino = pasoDeError(k);
    if (destino !== paso) ir(destino);
    setTimeout(() => document.getElementById(`c-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), destino !== paso ? 350 : 0);
    toast('Revisa los campos marcados.', 'error');
  };

  // Al corregir un campo, su error desaparece (los demás siguen hasta corregirlos).
  useEffect(() => {
    setErrors((prev) => {
      const keys = Object.keys(prev);
      if (!keys.length) return prev;
      const fresh = erroresDatos();
      const kept: Errores = {};
      // Se mantiene con el mensaje actual (la causa puede haber cambiado).
      for (const k of keys) if (fresh[k] || pasoDeError(k) === 'firma' || k === 'programaciones') kept[k] = fresh[k] ?? prev[k];
      return keys.every((k) => kept[k] === prev[k]) ? prev : kept;
    });
  }, [erroresDatos]);

  /** Las programaciones no van en los datos (son archivos): se comprueban aparte. */
  const errorProgramaciones = (): Errores =>
    programaciones.length < CAMPAMENTO.minProgramaciones ? { programaciones: 'Añade la programación del campamento (al menos un archivo).' } : {};

  const siguiente = () => {
    // Antes de la revisión se comprueba todo (por si el borrador viene de antes); en el resto, solo el paso.
    const e = paso === 'proyecto' ? { ...erroresDatos(), ...errorProgramaciones() } : delPaso(erroresDatos(), paso);
    if (Object.keys(e).length) return irAlError(e);
    ir(ORDEN[ORDEN.indexOf(paso) + 1]);
  };
  const atras = () => (paso === 'campamento' ? onCancel() : ir(ORDEN[ORDEN.indexOf(paso) - 1]));

  // Al llegar a la revisión se genera la vista previa (sin firma).
  const [previewError, setPreviewError] = useState<unknown>(null);
  useEffect(() => {
    if (paso !== 'revision' || preview) return;
    let cancelado = false;
    setPreviewBusy(true);
    setPreviewError(null);
    api
      .post<{ pdf: string }>(`/api/groups/${groupId}/campamentos/vista-previa`, { data: c })
      .then((r) => !cancelado && setPreview(base64ToBytes(r.pdf)))
      .catch((er) => {
        if (cancelado) return;
        if (er instanceof ApiError && er.data?.errors) irAlError(er.data.errors as Errores);
        else setPreviewError(er);
      })
      .finally(() => !cancelado && setPreviewBusy(false));
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paso, preview]);

  const addFiles = (files: File[]) => {
    const ok: File[] = [];
    for (const f of files) {
      if (!ACEPTA.split(',').includes(f.type)) toast(`«${f.name}»: solo PDF, JPG o PNG.`, 'error');
      else if (f.size > CAMPAMENTO.maxAdjuntoMB * 1024 * 1024) toast(`«${f.name}» ocupa más de ${CAMPAMENTO.maxAdjuntoMB} MB.`, 'error');
      else ok.push(f);
    }
    setAdjuntos((a) => {
      const next = [...a, ...ok];
      if (next.length > CAMPAMENTO.maxAdjuntos) toast(`Como máximo ${CAMPAMENTO.maxAdjuntos} adjuntos.`, 'error');
      return next.slice(0, CAMPAMENTO.maxAdjuntos);
    });
  };

  const addProgramaciones = (files: File[]) => {
    const ok = files.filter((f) => {
      if (!ACEPTA.split(',').includes(f.type)) toast(`«${f.name}»: solo PDF, JPG o PNG.`, 'error');
      else if (f.size > CAMPAMENTO.maxAdjuntoMB * 1024 * 1024) toast(`«${f.name}» ocupa más de ${CAMPAMENTO.maxAdjuntoMB} MB.`, 'error');
      else return true;
      return false;
    });
    if (ok.length) setErrors(({ programaciones: _, ...resto }) => resto);
    setProgramaciones((a) => {
      const next = [...a, ...ok];
      if (next.length > CAMPAMENTO.maxProgramaciones) toast(`Como máximo ${CAMPAMENTO.maxProgramaciones} programaciones.`, 'error');
      return next.slice(0, CAMPAMENTO.maxProgramaciones);
    });
  };

  const enviar = async () => {
    // El DNI del jefe/a configurado no llega a la web: lo compara el servidor. Aquí basta con que esté escrito.
    const e = { ...validarCampamento(c, p, c.jefe.dni || '-', { firma: true }), ...errorProgramaciones() };
    if (!c.jefe.dni) e['jefe.dni'] = 'Escribe tu DNI/NIE.';
    if (!correoVerificado) e['correoJefe'] = correoNorm ? 'Verifica el correo con el código que le hemos enviado.' : 'Escribe el correo personal del jefe/a de grupo y verifícalo.';
    if (firmaVacia) e['firma'] = 'Firma en el recuadro.';
    if (Object.keys(e).length) return irAlError(e);
    const signature = pad.current?.toPng();
    if (!signature) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('payload', JSON.stringify({ data: c, signature, campamentoId, email: correoNorm, emailToken: verificacion?.token }));
      for (const f of programaciones) form.append('programacion', f, f.name);
      for (const f of adjuntos) form.append('adjunto', f, f.name);
      const res = await fetch(apiUrl(`/api/groups/${groupId}/campamentos`), { method: 'POST', credentials: 'include', body: form });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new ApiError(res.status, json?.error ?? 'Algo ha fallado. Inténtalo de nuevo.', json?.code ?? 'error', json);
      onDone(json as Presentada);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (er) {
      if (er instanceof ApiError && er.code === 'validation' && er.data?.errors) irAlError(er.data.errors as Errores);
      if (er instanceof ApiError && er.code === 'email_unverified') {
        setVerificacion(null);
        return irAlError({ correoJefe: er.message });
      }
      setError(er instanceof TypeError ? 'No hay conexión con el servidor. Comprueba la red e inténtalo de nuevo.' : er);
    } finally {
      setBusy(false);
    }
  };

  const setPersona = (k: 'responsable' | 'subresponsable', campo: 'nombre' | 'dni' | 'titulacion', v: string) => setC((x) => ({ ...x, [k]: { ...x[k], [campo]: v } }));
  const setResp = (i: number, patch: Partial<Campamento['responsables'][number]>) =>
    setC((x) => ({ ...x, responsables: x.responsables.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const setMarcha = (i: number, patch: Partial<Campamento['marchas'][number]>) => setC((x) => ({ ...x, marchas: x.marchas.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));

  const idx = ORDEN.indexOf(paso);
  return (
    <div className="flex flex-col gap-4">
      <div ref={topRef} className="scroll-mt-20" />
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" icon={<ArrowLeft aria-hidden className="size-4" />} onClick={onCancel} disabled={busy}>
          Salir
        </Button>
        <span className="text-caption text-fg-3">Se guarda lo que llevas hasta que cierres la pestaña.</span>
      </div>
      <Progress steps={PASOS} current={idx} />
      {campamentoId && paso === 'campamento' && (
        <div className="flex flex-col gap-1 rounded-xl bg-warn-soft p-3.5 text-warn-fg">
          <p className="text-ui font-semibold">Vas a volver a presentar «{c.nombre}»</p>
          {comentario && <p className="text-ui whitespace-pre-line">Comentario del delegado/a: {comentario}</p>}
          <p className="text-caption">Se generan los documentos de nuevo (versión siguiente) y el delegado/a recibe un enlace nuevo. Tendrás que volver a firmar.</p>
        </div>
      )}

      {paso === 'campamento' && (
        <Section title="Campamento">
          <ChoiceGroup<TipoCampamento>
            id="c-tipo"
            label={<Label required>Tipo</Label>}
            value={c.tipo}
            onChange={(v) => set('tipo', v)}
            columns={3}
            options={(Object.keys(TIPOS_CAMPAMENTO) as TipoCampamento[]).map((k) => ({ value: k, label: TIPOS_CAMPAMENTO[k] }))}
          />
          <Input
            id="c-nombre"
            label={<Label required>Nombre del campamento</Label>}
            hint="Para la carpeta en Drive y los correos. Por ejemplo: «Campamento de verano Sierra de Grazalema»."
            value={c.nombre}
            error={err('nombre')}
            onChange={(e) => set('nombre', e.target.value)}
          />
          <Input id="c-lugar" label={<Label required>Lugar (instalación o paraje)</Label>} value={c.lugar} error={err('lugar')} onChange={(e) => set('lugar', e.target.value)} />
          <Grid>
            <Input id="c-localidad" label={<Label required>Localidad</Label>} value={c.localidad} error={err('localidad')} onChange={(e) => set('localidad', e.target.value)} />
            <Input id="c-provincia" label={<Label required>Provincia</Label>} value={c.provincia} error={err('provincia')} onChange={(e) => set('provincia', e.target.value)} />
          </Grid>
          <Grid>
            <Input id="c-desde" type="date" label={<Label required>Primer día</Label>} value={c.desde} error={err('desde')} onChange={(e) => set('desde', e.target.value)} />
            <Input
              id="c-hasta"
              type="date"
              min={c.desde || undefined}
              label={<Label required>Último día</Label>}
              value={c.hasta}
              error={err('hasta')}
              hint={dias.length ? `${dias.length} días` : undefined}
              onChange={(e) => set('hasta', e.target.value)}
            />
          </Grid>
        </Section>
      )}

      {paso === 'responsables' && (
        <>
          <Section title="Responsables de la actividad" description="Aparecen en la solicitud y en el permiso de campamento.">
            {(['responsable', 'subresponsable'] as const).map((k) => (
              <fieldset key={k} className="flex flex-col gap-3">
                <legend className="mb-2 text-ui font-semibold">{k === 'responsable' ? 'Responsable del campamento' : 'Subresponsable'}</legend>
                <div className="grid gap-4 sm:grid-cols-[1fr_160px_160px]">
                  <Input id={`c-${k}.nombre`} label={<Label required>Nombre y apellidos</Label>} value={c[k].nombre} error={err(`${k}.nombre`)} onChange={(e) => setPersona(k, 'nombre', e.target.value)} />
                  <Input
                    id={`c-${k}.dni`}
                    label={<Label required>DNI/NIE</Label>}
                    autoCapitalize="characters"
                    value={c[k].dni}
                    error={err(`${k}.dni`)}
                    onChange={(e) => setPersona(k, 'dni', e.target.value)}
                  />
                  <Input
                    id={`c-${k}.titulacion`}
                    list="titulaciones"
                    label={<Label required>Titulación</Label>}
                    value={c[k].titulacion}
                    error={err(`${k}.titulacion`)}
                    onChange={(e) => setPersona(k, 'titulacion', e.target.value)}
                  />
                </div>
              </fieldset>
            ))}
            <datalist id="titulaciones">
              {CAMPAMENTO.titulaciones.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </Section>

          <Section title="Jefe/a de grupo" description="Firma la solicitud y las declaraciones como representante del grupo. El nombre y el DNI son los que tiene configurados el grupo.">
            <Grid>
              <Input label="Nombre y apellidos" value={info.group.jefeNombre ?? ''} disabled readOnly />
              <Input
                id="c-jefe.titulacion"
                list="titulaciones"
                label={<Label required>Titulación</Label>}
                value={c.jefe.titulacion}
                error={err('jefe.titulacion')}
                onChange={(e) => set('jefe', { ...c.jefe, titulacion: e.target.value })}
              />
            </Grid>
            <Switch
              label="El jefe/a de grupo asiste al campamento completo"
              description="Si no, las dos declaraciones las firma también el responsable de la actividad."
              checked={c.jefeAsiste}
              onChange={(v) => set('jefeAsiste', v)}
            />
            {!c.jefeAsiste && (
              <Input
                id="c-correoResponsable"
                type="email"
                inputMode="email"
                autoComplete="off"
                label={<Label required>Correo personal del responsable de la actividad</Label>}
                hint={`Le llegará un enlace para firmar las dos declaraciones${c.responsable.nombre ? ` (${c.responsable.nombre})` : ''}; verificará el correo con un código. La revisión empieza cuando firme.`}
                value={c.correoResponsable}
                error={err('correoResponsable')}
                onChange={(e) => set('correoResponsable', e.target.value)}
              />
            )}
          </Section>
        </>
      )}

      {paso === 'asistencia' && (
        <Section title="Cuadro de asistencia" description="Con estos datos se genera el cuadro de asistencia en PDF.">
          <fieldset id="c-ninos" className="flex flex-col gap-2">
            <legend className="mb-2 text-ui font-semibold">Participantes por rama</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {info.ramas.map((r) => (
                <Input
                  key={r}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  label={r}
                  value={c.ninos[r] ?? 0}
                  onChange={(e) => set('ninos', { ...c.ninos, [r]: num(e.target.value) })}
                />
              ))}
            </div>
            {err('ninos') && <p className="text-caption font-medium text-no-fg">{err('ninos')}</p>}
          </fieldset>
          <Grid>
            <Input type="number" inputMode="numeric" min={0} label="Rutas en servicio" hint="Que ayudan en el campamento sin ser participantes." value={c.rutasServicio} onChange={(e) => set('rutasServicio', num(e.target.value))} />
            <Input type="number" inputMode="numeric" min={0} label="Personal de cocina" value={c.cocina} onChange={(e) => set('cocina', num(e.target.value))} />
          </Grid>

          <fieldset id="c-responsables" className="flex flex-col gap-3">
            <legend className="mb-1 text-ui font-semibold">Responsables que asisten</legend>
            <p className="text-caption text-fg-3">{dias.length ? 'Marca los días que va cada uno.' : 'Indica primero las fechas del campamento para marcar los días.'}</p>
            {err('responsables') && <p className="text-caption font-medium text-no-fg">{err('responsables')}</p>}
            <ul className="flex flex-col gap-3">
              {c.responsables.map((r, i) => {
                const todos = dias.length > 0 && dias.every((d) => r.dias.includes(d));
                return (
                  <li key={i} className="flex flex-col gap-3 rounded-xl bg-surface-2 p-3">
                    <div className="grid gap-3 sm:grid-cols-[1fr_150px_170px_auto] sm:items-end">
                      <Input id={`c-responsables.${i}.nombre`} label={<Label required>Nombre y apellidos</Label>} value={r.nombre} error={err(`responsables.${i}.nombre`)} onChange={(e) => setResp(i, { nombre: e.target.value })} />
                      <Select id={`c-responsables.${i}.titulacion`} label="Titulación" value={r.titulacion} onChange={(e) => setResp(i, { titulacion: e.target.value })}>
                        <option value="">Ninguna</option>
                        {CAMPAMENTO.titulacionesAsistente.map((x) => (
                          <option key={x} value={x}>
                            {x}
                          </option>
                        ))}
                      </Select>
                      <Select id={`c-responsables.${i}.rama`} label={<Label required>Va con</Label>} value={r.rama} error={err(`responsables.${i}.rama`)} onChange={(e) => setResp(i, { rama: e.target.value })}>
                        <option value="">Elige</option>
                        {info.destinos.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </Select>
                      <IconButton label={`Quitar a ${r.nombre || `el responsable ${i + 1}`}`} disabled={c.responsables.length === 1} onClick={() => set('responsables', c.responsables.filter((_, j) => j !== i))}>
                        <Trash2 aria-hidden className="size-5" />
                      </IconButton>
                    </div>
                    {dias.length > 0 && (
                      <div id={`c-responsables.${i}.dias`} className="flex flex-col gap-1.5">
                        <div className="flex flex-wrap gap-1.5">
                          <DiaChip activo={todos} onClick={() => setResp(i, { dias: todos ? [] : [...dias] })}>
                            Todos
                          </DiaChip>
                          {dias.map((d) => (
                            <DiaChip key={d} activo={r.dias.includes(d)} onClick={() => setResp(i, { dias: r.dias.includes(d) ? r.dias.filter((x) => x !== d) : [...r.dias, d].sort() })}>
                              {diaCorto(d)}
                            </DiaChip>
                          ))}
                        </div>
                        {err(`responsables.${i}.dias`) && <p className="text-caption font-medium text-no-fg">{err(`responsables.${i}.dias`)}</p>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <Button
              className="self-start"
              size="sm"
              icon={<Plus aria-hidden className="size-4" />}
              disabled={c.responsables.length >= CAMPAMENTO.maxResponsables}
              onClick={() => set('responsables', [...c.responsables, { nombre: '', titulacion: '', rama: '', dias: [...dias], autobus: false }])}
            >
              Añadir responsable
            </Button>
          </fieldset>

          <p className="rounded-xl bg-accent-soft p-3 text-ui text-accent-fg">
            <strong>Total: {t.total} {t.total === 1 ? 'persona' : 'personas'}</strong> · {t.ninos} {t.ninos === 1 ? 'participante' : 'participantes'} · {t.responsables}{' '}
            {t.responsables === 1 ? 'responsable' : 'responsables'} ({t.titulados} con titulación, {t.sinTitulacion} sin ella)
            {c.rutasServicio ? ` · ${c.rutasServicio} rutas en servicio` : ''}
            {c.cocina ? ` · ${c.cocina} en cocina` : ''}
          </p>
        </Section>
      )}

      {paso === 'marchas' && (
        <Section title="Marchas, raid y transporte" description="También van en el cuadro de asistencia.">
          <div className="flex flex-col gap-3 rounded-xl border border-line p-3">
            <Switch
              label="Hay marchas"
              description="Indica qué rama sale y de qué día a qué día (y si pernoctan fuera)."
              checked={c.hayMarchas}
              onChange={(v) => setC((x) => ({ ...x, hayMarchas: v, marchas: v && !x.marchas.length ? [{ rama: '', desde: '', hasta: '', pernocta: true }] : x.marchas }))}
            />
            {c.hayMarchas && (
              <div id="c-marchas" className="flex flex-col gap-3">
                {err('marchas') && <p className="text-caption font-medium text-no-fg">{err('marchas')}</p>}
                {c.marchas.map((m, i) => (
                  <div key={i} className="grid items-end gap-3 rounded-xl bg-surface-2 p-3 sm:grid-cols-[1fr_1fr_1fr_auto_auto]">
                    <Select id={`c-marchas.${i}.rama`} label="Rama" value={m.rama} error={err(`marchas.${i}.rama`)} onChange={(e) => setMarcha(i, { rama: e.target.value })}>
                      <option value="">Elige</option>
                      {info.ramas.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </Select>
                    <Select id={`c-marchas.${i}.desde`} label="Desde" value={m.desde} error={err(`marchas.${i}.desde`)} onChange={(e) => setMarcha(i, { desde: e.target.value })}>
                      <option value="">Día</option>
                      {dias.map((d) => (
                        <option key={d} value={d}>
                          {diaCorto(d)}
                        </option>
                      ))}
                    </Select>
                    <Select id={`c-marchas.${i}.hasta`} label="Hasta" value={m.hasta} error={err(`marchas.${i}.hasta`)} onChange={(e) => setMarcha(i, { hasta: e.target.value })}>
                      <option value="">Día</option>
                      {dias.map((d) => (
                        <option key={d} value={d}>
                          {diaCorto(d)}
                        </option>
                      ))}
                    </Select>
                    <div className="pb-2">
                      <Switch label="Pernoctan" checked={m.pernocta} onChange={(v) => setMarcha(i, { pernocta: v })} />
                    </div>
                    <IconButton label={`Quitar la marcha ${i + 1}`} onClick={() => set('marchas', c.marchas.filter((_, j) => j !== i))}>
                      <Trash2 aria-hidden className="size-5" />
                    </IconButton>
                  </div>
                ))}
                <Button
                  className="self-start"
                  size="sm"
                  icon={<Plus aria-hidden className="size-4" />}
                  disabled={c.marchas.length >= CAMPAMENTO.maxMarchas}
                  onClick={() => set('marchas', [...c.marchas, { rama: '', desde: '', hasta: '', pernocta: true }])}
                >
                  Añadir marcha
                </Button>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
            <Switch label="Hay raid" checked={c.raid} onChange={(v) => setC((x) => ({ ...x, raid: v, raidAutorizaciones: v && x.raidAutorizaciones }))} />
            {c.raid && <Switch label="Tenemos recogidas las autorizaciones del raid" checked={c.raidAutorizaciones} onChange={(v) => set('raidAutorizaciones', v)} />}
          </div>

          <Grid>
            <Input type="number" inputMode="numeric" min={0} label="Autobuses" hint="0 si no vais en autobús." value={c.autobuses} onChange={(e) => set('autobuses', num(e.target.value))} />
          </Grid>
          {c.autobuses > 0 && (
            <div id="c-tituladosBus" className="flex flex-col gap-2 rounded-xl border border-line p-3">
              <div>
                <p className="text-ui font-medium">
                  ¿Qué responsables van en el autobús? <span className="text-no-fg">*</span>
                </p>
                <p className="text-caption text-fg-3">
                  Tiene que ir al menos uno con titulación. Salen marcados en el cuadro de asistencia.
                  {(() => {
                    const enBus = c.responsables.filter((r) => r.autobus);
                    const tit = enBus.filter((r) => r.titulacion).length;
                    return enBus.length ? ` Van ${enBus.length} (${tit} con titulación).` : '';
                  })()}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {c.responsables.map((r, i) => (
                  <DiaChip key={i} capitalize={false} activo={r.autobus} onClick={() => setResp(i, { autobus: !r.autobus })}>
                    {r.nombre || `Responsable ${i + 1}`}
                    {r.titulacion ? ` · ${r.titulacion}` : ''}
                  </DiaChip>
                ))}
              </div>
              {err('tituladosBus') && <p className="text-caption font-medium text-no-fg">{err('tituladosBus')}</p>}
            </div>
          )}
        </Section>
      )}

      {paso === 'proyecto' && (
        <>
          <Section title="Proyecto del campamento" description="Lo que aparece en la solicitud.">
            <Textarea
              id="c-objetivos.pais"
              rows={3}
              label={<Label required>Objetivo de grupo: construcción de un país mejor</Label>}
              value={c.objetivos.pais}
              error={err('objetivos.pais')}
              onChange={(e) => set('objetivos', { ...c.objetivos, pais: e.target.value })}
            />
            <Textarea
              id="c-objetivos.responsabilidad"
              rows={3}
              label={<Label required>Objetivo de grupo: responsabilidad</Label>}
              value={c.objetivos.responsabilidad}
              error={err('objetivos.responsabilidad')}
              onChange={(e) => set('objetivos', { ...c.objetivos, responsabilidad: e.target.value })}
            />
            <Textarea
              id="c-objetivos.fe"
              rows={3}
              label={<Label required>Objetivo de grupo: fe</Label>}
              value={c.objetivos.fe}
              error={err('objetivos.fe')}
              onChange={(e) => set('objetivos', { ...c.objetivos, fe: e.target.value })}
            />
            <Textarea id="c-actividades" rows={4} label={<Label required>Actividades previstas</Label>} value={c.actividades} error={err('actividades')} onChange={(e) => set('actividades', e.target.value)} />
            <Textarea id="c-horario" rows={4} label={<Label required>Horario tipo</Label>} value={c.horario} error={err('horario')} onChange={(e) => set('horario', e.target.value)} />
            <Textarea id="c-itinerarios" rows={3} label={<Label optional>Itinerarios de marchas y raid</Label>} value={c.itinerarios} onChange={(e) => set('itinerarios', e.target.value)} />
            <Textarea id="c-instalaciones" rows={3} label={<Label required>Instalaciones</Label>} value={c.instalaciones} error={err('instalaciones')} onChange={(e) => set('instalaciones', e.target.value)} />
            <Textarea id="c-acceso" rows={3} label={<Label required>Acceso al lugar</Label>} value={c.acceso} error={err('acceso')} onChange={(e) => set('acceso', e.target.value)} />
          </Section>

          <Section
            title={
              <>
                Programaciones <span className="text-no-fg">*</span>
              </>
            }
            description={`La programación del campamento, de ${CAMPAMENTO.minProgramaciones} a ${CAMPAMENTO.maxProgramaciones} archivos (PDF, JPG o PNG, hasta ${CAMPAMENTO.maxAdjuntoMB} MB). La revisa animación pedagógica.`}
          >
            <div id="c-programaciones" className="flex flex-col gap-3">
              <input ref={progInput} type="file" accept={ACEPTA} multiple className="sr-only" onChange={(e) => (addProgramaciones(Array.from(e.target.files ?? [])), (e.target.value = ''))} />
              {programaciones.length > 0 && (
                <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
                  {programaciones.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-3 py-2">
                      <ClipboardList aria-hidden className="size-4 shrink-0 text-fg-3" />
                      <span className="min-w-0 flex-1 truncate text-ui">{f.name}</span>
                      <span className="text-caption text-fg-3">{fmtSize(f.size)}</span>
                      <IconButton label={`Quitar ${f.name}`} onClick={() => setProgramaciones((a) => a.filter((_, j) => j !== i))}>
                        <Trash2 aria-hidden className="size-4" />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              )}
              {err('programaciones') && <p className="text-caption font-medium text-no-fg">{err('programaciones')}</p>}
              <Button
                className="self-start"
                icon={<ClipboardList aria-hidden className="size-4" />}
                disabled={programaciones.length >= CAMPAMENTO.maxProgramaciones || busy}
                onClick={() => progInput.current?.click()}
              >
                Añadir programación
              </Button>
              {!!campamentoId && <p className="text-caption text-fg-3">Al volver a presentarla hay que subir otra vez las programaciones y los adjuntos.</p>}
            </div>
          </Section>

          <Section
            title="Adjuntos (opcional)"
            description={`Permisos del lugar, croquis… PDF, JPG o PNG, hasta ${CAMPAMENTO.maxAdjuntos} archivos de ${CAMPAMENTO.maxAdjuntoMB} MB. Se guardan en la misma carpeta.`}
          >
            <input ref={fileInput} type="file" accept={ACEPTA} multiple className="sr-only" onChange={(e) => (addFiles(Array.from(e.target.files ?? [])), (e.target.value = ''))} />
            {adjuntos.length > 0 && (
              <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
                {adjuntos.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-3 py-2">
                    <Paperclip aria-hidden className="size-4 shrink-0 text-fg-3" />
                    <span className="min-w-0 flex-1 truncate text-ui">{f.name}</span>
                    <span className="text-caption text-fg-3">{fmtSize(f.size)}</span>
                    <IconButton label={`Quitar ${f.name}`} onClick={() => setAdjuntos((a) => a.filter((_, j) => j !== i))}>
                      <Trash2 aria-hidden className="size-4" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}
            <Button className="self-start" icon={<Paperclip aria-hidden className="size-4" />} disabled={adjuntos.length >= CAMPAMENTO.maxAdjuntos || busy} onClick={() => fileInput.current?.click()}>
              Añadir archivos
            </Button>
          </Section>
        </>
      )}

      {paso === 'revision' && (
        <div className="flex flex-col gap-4">
          <Card className="p-4 sm:p-6">
            <h2 className="text-title font-semibold">Revisa los documentos</h2>
            <p className="mt-1 text-ui text-fg-2">
              La solicitud, el cuadro de asistencia y las dos declaraciones, todavía sin firmar. Si hay algo que corregir, vuelve atrás.
              {` Se ${programaciones.length === 1 ? 'adjuntará 1 programación' : `adjuntarán ${programaciones.length} programaciones`}`}
              {adjuntos.length > 0 ? ` y ${adjuntos.length} ${adjuntos.length === 1 ? 'archivo' : 'archivos'} más.` : '.'}
            </p>
          </Card>
          {previewBusy && <Spinner label="Preparando los documentos…" />}
          <ErrorNote error={previewError} />
          {preview && (
            <div className="-mx-4 rounded-none bg-surface-2 sm:mx-0 sm:rounded-2xl">
              <PdfViewer data={preview} />
            </div>
          )}
        </div>
      )}

      {paso === 'firma' && (
        <CorreoJefe
          groupId={groupId}
          correo={correoJefe}
          onCorreo={setCorreoJefe}
          verificado={correoVerificado}
          onVerificado={(token) => {
            setVerificacion({ email: correoNorm, token });
            setErrors(({ correoJefe: _, ...resto }) => resto);
          }}
          error={err('correoJefe')}
        />
      )}
      {paso === 'firma' && (
        <Section title="Firma" description="Firma el jefe/a de grupo: la firma se estampa en la solicitud y en las dos declaraciones.">
          <Grid>
            <Input id="c-lugarFirma" label={<Label required>Lugar de la firma</Label>} value={c.lugarFirma} error={err('lugarFirma')} onChange={(e) => set('lugarFirma', e.target.value)} />
            <Input
              id="c-jefe.dni"
              label={<Label required>DNI/NIE del jefe/a de grupo</Label>}
              hint="Tiene que coincidir con el configurado en el grupo."
              autoCapitalize="characters"
              autoComplete="off"
              value={c.jefe.dni}
              error={err('jefe.dni')}
              onChange={(e) => set('jefe', { ...c.jefe, dni: e.target.value })}
            />
          </Grid>
          <CheckCard id="c-declaraciones" checked={c.declaraciones} onChange={(v) => set('declaraciones', v)} error={err('declaraciones')} required>
            Como jefe/a de grupo y representante de la entidad, declaro que los datos son ciertos y firmo la solicitud, la declaración responsable de tenencia de la
            documentación y la declaración responsable para la autorización del campamento, tal como aparecen en la vista previa.
          </CheckCard>
          {!c.jefeAsiste && (
            <p className="rounded-xl bg-surface-2 px-3 py-2 text-ui text-fg-2">
              Como el jefe/a no asiste al campamento completo, al presentarla se enviará un enlace a {c.correoResponsable || 'el responsable de la actividad'} para que firme
              también las dos declaraciones. La revisión empieza cuando firme.
            </p>
          )}
          <div id="c-firma">
            <SignaturePad ref={pad} onChange={setFirmaVacia} disabled={busy} error={err('firma')} />
          </div>
          <ErrorNote error={error} />
        </Section>
      )}

      {/* Navegación entre pasos, fija abajo (encima de la barra de apartados en el móvil). */}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 md:bottom-4">
        <div className="flex items-center gap-3 rounded-2xl bg-surface/95 p-2 shadow-raised backdrop-blur">
          <Button variant="secondary" size="lg" onClick={atras} disabled={busy} icon={<ArrowLeft aria-hidden className="size-5" />}>
            <span className="max-sm:sr-only">{paso === 'campamento' ? 'Salir' : 'Atrás'}</span>
          </Button>
          <span className="tabular flex-1 whitespace-nowrap text-center text-caption text-fg-3">
            {idx + 1} / {PASOS.length}
          </span>
          {paso === 'firma' ? (
            <Button variant="primary" size="lg" loading={busy} icon={<Send aria-hidden className="size-5" />} onClick={enviar}>
              {busy ? 'Guardando…' : campamentoId ? 'Firmar y volver a presentar' : 'Firmar y presentar'}
            </Button>
          ) : (
            <Button variant="primary" size="lg" onClick={siguiente} disabled={paso === 'revision' && !preview}>
              {paso === 'revision' ? 'Todo correcto: firmar' : 'Siguiente'}
              <ArrowRight aria-hidden className="size-5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Correo personal del jefe/a de grupo y código de un solo uso: acredita que la firma es suya. */
function CorreoJefe({
  groupId,
  correo,
  onCorreo,
  verificado,
  onVerificado,
  error,
}: {
  groupId: number;
  correo: string;
  onCorreo: (v: string) => void;
  verificado: boolean;
  onVerificado: (token: string) => void;
  error?: string;
}) {
  const email = correo.trim().toLowerCase();
  const [enviadoA, setEnviadoA] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'send' | 'verify' | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [espera, setEspera] = useState(0);
  const enviado = enviadoA === email;

  useEffect(() => {
    if (!espera) return;
    const t = setTimeout(() => setEspera((x) => x - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const enviar = async () => {
    setBusy('send');
    setFallo(null);
    try {
      await api.post(`/api/groups/${groupId}/campamentos/codigo`, { email });
      setEnviadoA(email);
      setCode('');
      setEspera(45);
      toast(`Código enviado a ${email}`);
    } catch (e) {
      setFallo(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const verificar = async () => {
    setBusy('verify');
    setFallo(null);
    try {
      const r = await api.post<{ emailToken: string }>(`/api/groups/${groupId}/campamentos/codigo/verificar`, { email, code });
      onVerificado(r.emailToken);
      setCode('');
    } catch (e) {
      setFallo(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      title="Correo del jefe/a de grupo"
      description="Tiene que ser el correo personal del jefe/a de grupo, no el del grupo. Le enviamos un código de 6 cifras para acreditar que la firma es suya; el correo queda en el registro de la firma de los documentos."
      aside={verificado ? <CircleCheck aria-label="Verificado" className="size-6 text-yes" /> : <Mail aria-hidden className="size-6 text-fg-3" />}
    >
      {verificado ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-yes-soft px-3.5 py-2.5 text-ui text-yes-fg">
          <span>
            Correo verificado: <strong>{email}</strong>
          </span>
          <Button variant="ghost" size="sm" onClick={() => onCorreo('')}>
            Cambiar
          </Button>
        </div>
      ) : (
        <>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              if (!enviado) void enviar();
            }}
          >
            <div className="flex-1">
              <Input
                id="c-correoJefe"
                type="email"
                inputMode="email"
                autoComplete="off"
                label={<Label required>Correo personal del jefe/a de grupo</Label>}
                value={correo}
                error={error}
                onChange={(e) => onCorreo(e.target.value)}
              />
            </div>
            {!enviado && (
              <Button type="submit" variant="primary" loading={busy === 'send'} disabled={!email} icon={<Mail aria-hidden className="size-4" />}>
                Enviar código
              </Button>
            )}
          </form>
          {enviado && (
            <form
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                void verificar();
              }}
            >
              <div className="sm:w-48">
                <Input
                  label="Código recibido"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="tabular text-center text-heading tracking-[0.3em]"
                  data-autofocus
                />
              </div>
              <Button type="submit" variant="primary" loading={busy === 'verify'} disabled={code.length !== 6}>
                Verificar
              </Button>
              <Button variant="ghost" disabled={espera > 0 || busy !== null} onClick={enviar}>
                {espera > 0 ? `Reenviar en ${espera} s` : 'Reenviar código'}
              </Button>
            </form>
          )}
          {enviado && <p className="text-caption text-fg-3">Que revise también la carpeta de spam o promociones. El código caduca en 10 minutos.</p>}
          {fallo && <ErrorNote error={fallo} />}
        </>
      )}
    </Section>
  );
}

function DiaChip({ activo, onClick, children, capitalize = true }: { activo: boolean; onClick: () => void; children: React.ReactNode; capitalize?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={cx(
        'h-9 rounded-lg border px-2.5 text-caption font-medium',
        capitalize && 'capitalize',
        activo ? 'border-accent bg-accent text-on-accent' : 'border-line-strong/50 bg-surface text-fg-2 hover:bg-surface-3',
      )}
    >
      {children}
    </button>
  );
}
