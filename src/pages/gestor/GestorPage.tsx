/**
 * Panel de revisión de las solicitudes de campamento de todos los grupos: secretaría (perfil gestor) da
 * el OK a los papeles, animación pedagógica a las programaciones y administración puede hacer las dos
 * cosas. Con los dos OK, al delegado/a le llega el enlace para firmar el permiso. Cualquiera puede
 * devolverla al grupo con un comentario. Arriba, las tareas pendientes; debajo, todas, con filtro.
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AlertTriangle, ArrowLeft, CalendarDays, CheckCircle2, ChevronRight, Circle, FolderOpen, MessageSquareWarning, Search, Send, Tent, Undo2 } from 'lucide-react';
import {
  MESES_DOC,
  TIPOS_CAMPAMENTO,
  normalizarFechasDoc,
  textoDiaMes,
  type DocFechaCorte,
  type FechasDocumentacion,
  type TipoCampamento,
} from '../../../shared/validation.ts';
import { api, type AreaRevision, type CampamentoFila, type DocCampamento, type Role } from '../../lib/api';
import { fmtDateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useSession } from '../../lib/session';
import { DocumentosCampamento, EstadoCampamento, NOMBRE_AREA, fechasCampamento, tipoCampamento } from '../../components/campamento';
import { Button, Card, Dialog, EmptyState, ErrorNote, Input, PageHeader, Segmented, Select, Spinner, Textarea } from '../../components/ui';
import { toast } from '../../components/Toast';

type Filtro = 'pendientes' | 'firmadas' | 'todas';

/** Qué revisa cada perfil (administración, las dos cosas). */
const AREAS_DE: Record<Role, AreaRevision[]> = { admin: ['secretaria', 'animacion'], gestor: ['secretaria'], animacion: ['animacion'], group: [] };
const QUE_REVISA: Record<AreaRevision, string> = { secretaria: 'la documentación', animacion: 'las programaciones' };
const faltan = (c: CampamentoFila) => (['secretaria', 'animacion'] as AreaRevision[]).filter((a) => !c.revision?.[a]);

/**
 * Lo que espera a alguien: el grupo (corregir), el responsable de la actividad (firmar), la revisión
 * (te toca a ti o a otra área), el delegado/a (firmar) o un enlace que hay que reenviar.
 */
function tarea(c: CampamentoFila, role: Role): { texto: string; urgente: boolean; mia: boolean } | null {
  if (c.estado === 'firmada') return null;
  if (c.devuelta) return { texto: `Devuelta al grupo por ${NOMBRE_AREA[c.devueltaPor ?? 'delegado'].toLowerCase()}: falta que la corrija`, urgente: false, mia: false };
  if (c.fase === 'firma_responsable') {
    if (!c.responsable || c.responsable.correo !== 'enviado' || c.responsable.caducado)
      return { texto: 'El enlace de firma no ha llegado al responsable de la actividad o ha caducado: reenvíalo', urgente: true, mia: false };
    return { texto: 'Falta que el responsable de la actividad firme las declaraciones', urgente: false, mia: false };
  }
  if (c.fase === 'revision') {
    const mias = faltan(c).filter((a) => AREAS_DE[role].includes(a));
    if (mias.length) return { texto: `Te toca: revisar ${mias.map((a) => QUE_REVISA[a]).join(' y ')} y dar el OK`, urgente: false, mia: true };
    return { texto: `Esperando el OK de ${faltan(c).map((a) => NOMBRE_AREA[a].toLowerCase()).join(' y ')}`, urgente: false, mia: false };
  }
  if (!c.enlace || c.enlace.correo !== 'enviado') return { texto: 'El enlace de firma no ha llegado al delegado/a: reenvíalo', urgente: true, mia: false };
  if (c.enlace.caducado) return { texto: 'El enlace de firma del delegado/a ha caducado: reenvíalo', urgente: true, mia: false };
  return { texto: 'Con los dos OK: pendiente de la firma del delegado/a', urgente: false, mia: false };
}

export default function GestorPage() {
  const { cid } = useParams();
  return cid ? <Detalle cid={cid} /> : <Panel />;
}

function Panel() {
  const { user } = useSession();
  const { data, error } = useApi<{ campamentos: CampamentoFila[] }>('/api/campamentos');
  const [filtro, setFiltro] = useState<Filtro>('pendientes');
  const [q, setQ] = useState('');
  const [fechasAbierto, setFechasAbierto] = useState(false);
  const lista = useMemo(() => data?.campamentos ?? [], [data]);
  const role = user?.role ?? 'gestor';
  const pendientes = lista.filter((c) => c.estado === 'pendiente');
  const urgentes = pendientes.filter((c) => tarea(c, role)?.urgente);
  const mias = pendientes.filter((c) => tarea(c, role)?.mia);

  const visibles = lista.filter((c) => {
    if (filtro === 'pendientes' && c.estado !== 'pendiente') return false;
    if (filtro === 'firmadas' && c.estado !== 'firmada') return false;
    const t = q.trim().toLowerCase();
    return !t || `${c.groupName} ${c.nombre} ${c.lugar} ${c.provincia}`.toLowerCase().includes(t);
  });

  return (
    <>
      <PageHeader
        title="Campamentos"
        subtitle="Solicitudes de campamento de los grupos. Revisa la documentación y sigue en qué estado está cada una."
        actions={
          <div className="flex flex-wrap gap-2">
            {user?.role === 'admin' && (
              <Link to="/grupo/campamentos" className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-ui font-medium text-fg-2 hover:bg-surface-2">
                Presentar por un grupo
              </Link>
            )}
            {role !== 'animacion' && (
              <Button icon={<CalendarDays aria-hidden className="size-4" />} onClick={() => setFechasAbierto(true)}>
                Fechas de las declaraciones
              </Button>
            )}
          </div>
        }
      />
      {error ? (
        <ErrorNote error={error} />
      ) : !data ? (
        <Spinner />
      ) : (
        <div className="flex flex-col gap-5">
          <section aria-labelledby="tareas" className="flex flex-col gap-3">
            <h2 id="tareas" className="text-title font-semibold">
              Tareas pendientes {pendientes.length > 0 && <span className="text-fg-3">({pendientes.length})</span>}
            </h2>
            {pendientes.length === 0 ? (
              <p className="rounded-xl bg-yes-soft p-3.5 text-ui text-yes-fg">No hay solicitudes pendientes. ¡Todo al día!</p>
            ) : (
              <>
                {mias.length > 0 && (
                  <p className="rounded-xl bg-accent-soft p-3 text-ui font-medium text-accent-fg">
                    {mias.length === 1 ? 'Tienes 1 solicitud por revisar.' : `Tienes ${mias.length} solicitudes por revisar.`}
                  </p>
                )}
                {urgentes.length > 0 && (
                  <p className="flex items-center gap-2 rounded-xl bg-no-soft p-3 text-ui text-no-fg">
                    <AlertTriangle aria-hidden className="size-5 shrink-0" />
                    {urgentes.length === 1 ? 'Hay 1 solicitud con un enlace de firma que hay que reenviar.' : `Hay ${urgentes.length} solicitudes con un enlace de firma que hay que reenviar.`}
                  </p>
                )}
                <ul className="flex flex-col gap-2">
                  {[...mias, ...pendientes.filter((c) => !mias.includes(c))].map((c) => (
                    <FilaPanel key={c.id} c={c} role={role} conTarea />
                  ))}
                </ul>
              </>
            )}
          </section>

          <section aria-labelledby="todas" className="flex flex-col gap-3">
            <h2 id="todas" className="text-title font-semibold">
              Solicitudes
            </h2>
            <div className="grid gap-3 sm:grid-cols-[1fr_320px] sm:items-end">
              <Input
                label={<span className="sr-only">Buscar</span>}
                placeholder="Buscar por grupo, campamento o lugar"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                trailing={<Search aria-hidden className="me-3 size-5 text-fg-3" />}
              />
              <Segmented<Filtro>
                label="Estado"
                value={filtro}
                onChange={setFiltro}
                options={[
                  { value: 'pendientes', label: 'Pendientes', count: pendientes.length },
                  { value: 'firmadas', label: 'Firmadas' },
                  { value: 'todas', label: 'Todas' },
                ]}
              />
            </div>
            {visibles.length === 0 ? (
              <EmptyState
                icon={<Tent />}
                title={!lista.length ? 'Aún no hay solicitudes' : q.trim() ? 'Ninguna coincide con la búsqueda' : filtro === 'pendientes' ? 'No hay solicitudes pendientes' : 'No hay solicitudes firmadas'}
              />
            ) : (
              <ul className="flex flex-col gap-2">
                {visibles.map((c) => (
                  <FilaPanel key={c.id} c={c} role={role} />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      {fechasAbierto && <FechasDialog onClose={() => setFechasAbierto(false)} />}
    </>
  );
}

const DOCS_CORTE: [DocFechaCorte, string][] = [
  ['tenencia', 'Declaración de tenencia (cuentas del grupo)'],
  ['autorizacion', 'Declaración para la autorización (cuentas y secretaría)'],
];

/**
 * Fecha de corte de la documentación en las dos declaraciones responsables, por tipo de campamento.
 * Se aplica a las solicitudes que se presenten a partir de ahora (las ya presentadas no cambian).
 */
function FechasDialog({ onClose }: { onClose: () => void }) {
  const { data, error } = useApi<{ fechas: FechasDocumentacion }>('/api/campamentos/ajustes');
  const [fechas, setFechas] = useState<FechasDocumentacion | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const actual = fechas ?? data?.fechas ?? null;

  const set = (tipo: TipoCampamento, doc: DocFechaCorte, patch: { dia?: number; mes?: number }) =>
    actual && setFechas({ ...actual, [tipo]: { ...actual[tipo], [doc]: { ...actual[tipo][doc], ...patch } } });

  const guardar = async () => {
    if (!actual) return;
    setBusy(true);
    setSaveError(null);
    try {
      await api.put('/api/campamentos/ajustes', { fechas: actual });
      toast('Fechas guardadas');
      onClose();
    } catch (e) {
      setSaveError(e);
    } finally {
      setBusy(false);
    }
  };

  // Vista previa del texto, ya corregida (31 de abril → 30 de abril).
  const previa = actual ? normalizarFechasDoc(actual) : null;
  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title="Fechas de las declaraciones"
      description="«Documentación al corriente a la fecha de …»: la fecha de corte de las cuentas y la secretaría en cada declaración. Se aplica a las solicitudes que se presenten a partir de ahora."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" loading={busy} disabled={!actual} onClick={guardar}>
            Guardar
          </Button>
        </>
      }
    >
      {error ? (
        <ErrorNote error={error} />
      ) : !actual || !previa ? (
        <Spinner />
      ) : (
        <div className="flex flex-col gap-4">
          {(Object.keys(TIPOS_CAMPAMENTO) as TipoCampamento[]).map((tipo) => (
            <fieldset key={tipo} className="flex flex-col gap-3 rounded-xl bg-surface-2 p-3">
              <legend className="sr-only">{TIPOS_CAMPAMENTO[tipo]}</legend>
              <p aria-hidden className="text-ui font-semibold">
                {TIPOS_CAMPAMENTO[tipo]}
              </p>
              {DOCS_CORTE.map(([doc, nombre]) => (
                <div key={doc} className="grid grid-cols-[80px_1fr] items-end gap-2 sm:grid-cols-[1fr_80px_150px]">
                  <p className="col-span-2 text-caption text-fg-2 sm:col-span-1 sm:pb-3">
                    {nombre}
                    <br />
                    <span className="text-fg-3">a {textoDiaMes(previa[tipo][doc])}</span>
                  </p>
                  <Input
                    label="Día"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={31}
                    value={actual[tipo][doc].dia}
                    onChange={(e) => set(tipo, doc, { dia: Number(e.target.value) })}
                  />
                  <Select label="Mes" value={actual[tipo][doc].mes} onChange={(e) => set(tipo, doc, { mes: Number(e.target.value) })}>
                    {MESES_DOC.map((m, i) => (
                      <option key={m} value={i + 1}>
                        {m}
                      </option>
                    ))}
                  </Select>
                </div>
              ))}
            </fieldset>
          ))}
          <ErrorNote error={saveError} />
        </div>
      )}
    </Dialog>
  );
}

function FilaPanel({ c, role, conTarea }: { c: CampamentoFila; role: Role; conTarea?: boolean }) {
  const t = conTarea ? tarea(c, role) : null;
  return (
    <Card as="li">
      <Link to={`/gestor/${c.id}`} className="flex items-center gap-3 rounded-2xl p-3.5 hover:bg-surface-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-ui font-semibold">
            {c.groupName} · {c.nombre}
          </p>
          <p className="truncate text-caption text-fg-2">
            {tipoCampamento(c)} · {fechasCampamento(c.desde, c.hasta)} · {c.lugar} ({c.provincia})
          </p>
          {t && <p className={t.urgente ? 'text-caption font-medium text-no-fg' : t.mia ? 'text-caption font-medium text-accent-fg' : 'text-caption text-fg-3'}>{t.texto}</p>}
        </div>
        <EstadoCampamento c={c} />
        <ChevronRight aria-hidden className="size-5 shrink-0 text-fg-3" />
      </Link>
    </Card>
  );
}

function Detalle({ cid }: { cid: string }) {
  const navigate = useNavigate();
  const { user } = useSession();
  const role = user?.role ?? 'gestor';
  const { data, error, setData } = useApi<{ campamento: CampamentoFila; historial: DocCampamento[] }>(`/api/campamentos/${cid}`);
  const [reenviando, setReenviando] = useState(false);
  const [okBusy, setOkBusy] = useState<AreaRevision | null>(null);
  const [devolver, setDevolver] = useState(false);
  const back = (
    <div>
      <Button variant="ghost" size="sm" icon={<ArrowLeft aria-hidden className="size-4" />} onClick={() => navigate('/gestor')}>
        Campamentos
      </Button>
    </div>
  );
  if (error)
    return (
      <div className="flex flex-col gap-3">
        {back}
        <ErrorNote error={error} />
      </div>
    );
  if (!data) return <Spinner />;
  const c = data.campamento;
  const t = tarea(c, role);
  const actualizar = (nuevo: CampamentoFila) => setData({ ...data, campamento: { ...c, ...nuevo, documentos: nuevo.documentos ?? c.documentos } });
  const pendiente = c.estado === 'pendiente' && !c.devuelta;
  const misAreas = AREAS_DE[role];
  const puedoOk = (a: AreaRevision) => pendiente && c.fase === 'revision' && !c.revision?.[a] && misAreas.includes(a);

  const reenviar = async () => {
    setReenviando(true);
    try {
      const r = await api.post<{ campamento: CampamentoFila; correo: string; a: 'responsable' | 'delegado' }>(`/api/campamentos/${c.id}/reenviar`);
      actualizar(r.campamento);
      const quien = r.a === 'responsable' ? 'al responsable de la actividad' : 'al delegado/a';
      toast(r.correo === 'enviado' ? `Enlace nuevo enviado ${quien}.` : `No se ha podido enviar (${r.correo}).`, r.correo === 'enviado' ? 'info' : 'error');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setReenviando(false);
    }
  };

  const darOk = async (area: AreaRevision) => {
    setOkBusy(area);
    try {
      const r = await api.post<{ campamento: CampamentoFila; delegado: string | null }>(`/api/campamentos/${c.id}/ok`, { area });
      actualizar(r.campamento);
      if (r.delegado === 'enviado') toast('OK registrado. Con los dos OK, le ha llegado al delegado/a el enlace para firmar el permiso.');
      else if (r.delegado) toast(`OK registrado, pero el enlace al delegado/a no se ha podido enviar (${r.delegado}): reenvíalo.`, 'error');
      else toast(`OK registrado. Falta el de ${NOMBRE_AREA[area === 'secretaria' ? 'animacion' : 'secretaria'].toLowerCase()}.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setOkBusy(null);
    }
  };

  const enlacePendiente = c.fase === 'firma_responsable' ? c.responsable : c.fase === 'delegado' ? c.enlace : null;

  return (
    <>
      <PageHeader back={back} title={c.nombre} subtitle={`${c.groupName} · ${tipoCampamento(c)} · ${fechasCampamento(c.desde, c.hasta)} · ${c.lugar} (${c.provincia})`} actions={<EstadoCampamento c={c} />} />
      <div className="flex flex-col gap-4">
        {t && (
          <p className={t.urgente ? 'rounded-xl bg-no-soft p-3.5 text-ui text-no-fg' : t.mia ? 'rounded-xl bg-accent-soft p-3.5 text-ui font-medium text-accent-fg' : 'rounded-xl bg-surface-2 p-3.5 text-ui text-fg-2'}>
            {t.texto}.
          </p>
        )}
        {c.devuelta && (
          <div className="rounded-xl bg-warn-soft p-3.5 text-warn-fg">
            <p className="flex items-center gap-2 text-ui font-semibold">
              <MessageSquareWarning aria-hidden className="size-5" /> Comentario de {NOMBRE_AREA[c.devueltaPor ?? 'delegado'].toLowerCase()} ({fmtDateTime(c.devueltaEn)})
            </p>
            <p className="mt-1 text-ui whitespace-pre-line">{c.comentario}</p>
          </div>
        )}

        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <h2 className="text-title font-semibold">Revisión</h2>
          <ul className="flex flex-col gap-2 text-ui">
            {c.responsable && (
              <PasoRevision hecho={Boolean(c.responsable.firmadaEn)} titulo="Firma del responsable de la actividad (el jefe/a no asiste entero)">
                {c.responsable.firmadaEn ? `Firmadas las dos declaraciones el ${fmtDateTime(c.responsable.firmadaEn)}` : 'Pendiente'}
              </PasoRevision>
            )}
            {(['secretaria', 'animacion'] as AreaRevision[]).map((a) => (
              <PasoRevision key={a} hecho={Boolean(c.revision?.[a])} titulo={`${NOMBRE_AREA[a]}: ${QUE_REVISA[a]}`}>
                {c.revision?.[a] ? `OK de ${c.revision[a]!.por} el ${fmtDateTime(c.revision[a]!.en)}` : 'Pendiente'}
              </PasoRevision>
            ))}
            <PasoRevision hecho={c.estado === 'firmada'} titulo="Delegado/a: firma del permiso">
              {c.estado === 'firmada' ? `Firmado por ${c.firmadaPor} el ${fmtDateTime(c.firmadaEn)}` : c.fase === 'delegado' ? 'Tiene el enlace para firmar' : 'Cuando estén los dos OK'}
            </PasoRevision>
          </ul>
          {pendiente && (misAreas.some(puedoOk) || misAreas.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {misAreas.filter(puedoOk).map((a) => (
                <Button key={a} variant="primary" icon={<CheckCircle2 aria-hidden className="size-4" />} loading={okBusy === a} onClick={() => darOk(a)}>
                  Dar el OK a {QUE_REVISA[a]}
                </Button>
              ))}
              <Button icon={<Undo2 aria-hidden className="size-4" />} onClick={() => setDevolver(true)}>
                Devolver al grupo
              </Button>
            </div>
          )}
          {pendiente && c.fase === 'firma_responsable' && <p className="text-caption text-fg-3">La revisión empieza cuando el responsable de la actividad firme las declaraciones.</p>}
        </Card>

        <Card className="flex flex-col gap-2 p-4 sm:p-5">
          <h2 className="text-title font-semibold">Seguimiento</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-ui">
            <dt className="text-fg-3">Presentada</dt>
            <dd>
              {fmtDateTime(c.presentadaEn)} por {c.presentadaPor}
              {c.version > 1 && ` (versión ${c.version})`}
            </dd>
            {enlacePendiente && pendiente && (
              <>
                <dt className="text-fg-3">{c.fase === 'firma_responsable' ? 'Enlace al responsable' : 'Enlace al delegado/a'}</dt>
                <dd>
                  {enlacePendiente.correo === 'enviado' ? `Enviado el ${fmtDateTime(enlacePendiente.enviadoEn)}` : `Sin enviar (${enlacePendiente.correo})`}
                  {enlacePendiente.envios > 1 && ` · ${enlacePendiente.envios} envíos`} · {enlacePendiente.caducado ? 'caducado' : `válido hasta el ${fmtDateTime(enlacePendiente.caduca)}`}
                </dd>
              </>
            )}
            <dt className="text-fg-3">Carpeta</dt>
            <dd className="break-words">{c.drivePath}</dd>
          </dl>
          <div className="mt-1 flex flex-wrap gap-2">
            {pendiente && c.fase !== 'revision' && (
              <Button size="sm" icon={<Send aria-hidden className="size-4" />} loading={reenviando} onClick={reenviar}>
                {c.fase === 'firma_responsable' ? 'Reenviar enlace al responsable' : 'Reenviar enlace al delegado/a'}
              </Button>
            )}
            {c.driveFolderLink && (
              <a href={c.driveFolderLink} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-ui font-medium text-fg-2 hover:bg-surface-2">
                <FolderOpen aria-hidden className="size-4" /> Carpeta en Drive
              </a>
            )}
          </div>
        </Card>

        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <h2 className="text-title font-semibold">Documentos{c.version > 1 ? ` (versión ${c.version})` : ''}</h2>
          <DocumentosCampamento docs={c.documentos ?? []} base={`/api/campamentos/${c.id}/documentos`} />
        </Card>
      </div>
      {devolver && <DevolverDialog c={c} areas={misAreas} onClose={() => setDevolver(false)} onDone={(nuevo) => (actualizar(nuevo), setDevolver(false))} />}
    </>
  );
}

function PasoRevision({ hecho, titulo, children }: { hecho: boolean; titulo: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      {hecho ? <CheckCircle2 aria-label="Hecho" className="mt-0.5 size-5 shrink-0 text-yes" /> : <Circle aria-label="Pendiente" className="mt-0.5 size-5 shrink-0 text-fg-3" />}
      <div>
        <p className="font-medium">{titulo}</p>
        <p className="text-caption text-fg-2">{children}</p>
      </div>
    </li>
  );
}

/** Devolver la solicitud al grupo con un comentario (administración elige en nombre de qué área). */
function DevolverDialog({ c, areas, onClose, onDone }: { c: CampamentoFila; areas: AreaRevision[]; onClose: () => void; onDone: (c: CampamentoFila) => void }) {
  const [comentario, setComentario] = useState('');
  const [area, setArea] = useState<AreaRevision>(areas[0] ?? 'secretaria');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const enviar = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ campamento: CampamentoFila; correo: string }>(`/api/campamentos/${c.id}/devolver`, { area, comentario });
      toast(r.correo === 'enviado' ? 'Devuelta. El grupo ha recibido tu comentario por correo.' : `Devuelta, pero el correo al grupo no ha salido (${r.correo}).`, r.correo === 'enviado' ? 'info' : 'error');
      onDone(r.campamento);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Devolver al grupo"
      description="El grupo recibirá un correo con tu comentario. Cuando la corrija y la vuelva a presentar, la revisión empezará de nuevo."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" loading={busy} disabled={comentario.trim().length < 5} onClick={enviar}>
            Devolver
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {areas.length > 1 && (
          <Select label="En nombre de" value={area} onChange={(e) => setArea(e.target.value as AreaRevision)}>
            {areas.map((a) => (
              <option key={a} value={a}>
                {NOMBRE_AREA[a]}
              </option>
            ))}
          </Select>
        )}
        <Textarea label="¿Qué hay que corregir o qué falta?" rows={5} maxLength={2000} value={comentario} onChange={(e) => setComentario(e.target.value)} data-autofocus />
        <ErrorNote error={error} />
      </div>
    </Dialog>
  );
}
