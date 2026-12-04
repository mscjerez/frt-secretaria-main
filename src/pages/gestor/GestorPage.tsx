/**
 * Panel de gestión (gestores y administración): solicitudes de campamento de todos los grupos.
 * Arriba, las tareas pendientes (pendientes de firma, devueltas, enlaces caducados o sin enviar);
 * debajo, todas, con filtro. El detalle muestra los documentos (leídos de Drive) y el historial.
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AlertTriangle, ArrowLeft, CalendarDays, ChevronRight, FolderOpen, MessageSquareWarning, Search, Send, Tent } from 'lucide-react';
import {
  MESES_DOC,
  TIPOS_CAMPAMENTO,
  normalizarFechasDoc,
  textoDiaMes,
  type DocFechaCorte,
  type FechasDocumentacion,
  type TipoCampamento,
} from '../../../shared/validation.ts';
import { api, type CampamentoFila, type DocCampamento } from '../../lib/api';
import { fmtDateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useSession } from '../../lib/session';
import { DocumentosCampamento, EstadoCampamento, fechasCampamento, tipoCampamento } from '../../components/campamento';
import { Button, Card, Dialog, EmptyState, ErrorNote, Input, PageHeader, Segmented, Select, Spinner } from '../../components/ui';
import { toast } from '../../components/Toast';

type Filtro = 'pendientes' | 'firmadas' | 'todas';

/** Lo que espera a alguien: el delegado/a (firmar), el grupo (corregir) o gestión (reenviar el enlace). */
function tarea(c: CampamentoFila): { texto: string; urgente: boolean } | null {
  if (c.estado === 'firmada') return null;
  if (c.devuelta) return { texto: 'Devuelta al grupo: falta que la corrija', urgente: false };
  if (!c.enlace || c.enlace.correo !== 'enviado') return { texto: 'El enlace de firma no ha llegado al delegado/a: reenvíalo', urgente: true };
  if (c.enlace.caducado) return { texto: 'El enlace de firma ha caducado: reenvíalo', urgente: true };
  return { texto: 'Revisar los documentos; pendiente de la firma del delegado/a', urgente: false };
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
  const pendientes = lista.filter((c) => c.estado === 'pendiente');
  const urgentes = pendientes.filter((c) => tarea(c)?.urgente);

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
            <Button icon={<CalendarDays aria-hidden className="size-4" />} onClick={() => setFechasAbierto(true)}>
              Fechas de las declaraciones
            </Button>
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
                {urgentes.length > 0 && (
                  <p className="flex items-center gap-2 rounded-xl bg-no-soft p-3 text-ui text-no-fg">
                    <AlertTriangle aria-hidden className="size-5 shrink-0" />
                    {urgentes.length === 1 ? 'Hay 1 solicitud cuyo enlace de firma hay que reenviar.' : `Hay ${urgentes.length} solicitudes cuyo enlace de firma hay que reenviar.`}
                  </p>
                )}
                <ul className="flex flex-col gap-2">
                  {pendientes.map((c) => (
                    <FilaPanel key={c.id} c={c} conTarea />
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
                  <FilaPanel key={c.id} c={c} />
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

function FilaPanel({ c, conTarea }: { c: CampamentoFila; conTarea?: boolean }) {
  const t = conTarea ? tarea(c) : null;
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
          {t && <p className={t.urgente ? 'text-caption font-medium text-no-fg' : 'text-caption text-fg-3'}>{t.texto}</p>}
        </div>
        <EstadoCampamento c={c} />
        <ChevronRight aria-hidden className="size-5 shrink-0 text-fg-3" />
      </Link>
    </Card>
  );
}

function Detalle({ cid }: { cid: string }) {
  const navigate = useNavigate();
  const { data, error, setData } = useApi<{ campamento: CampamentoFila; historial: DocCampamento[] }>(`/api/campamentos/${cid}`);
  const [reenviando, setReenviando] = useState(false);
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
  const t = tarea(c);
  const anteriores = data.historial.filter((d) => d.version < c.version && d.tipo !== 'permiso');

  const reenviar = async () => {
    setReenviando(true);
    try {
      const r = await api.post<{ campamento: CampamentoFila; correo: string }>(`/api/campamentos/${c.id}/reenviar`);
      setData({ ...data, campamento: { ...c, ...r.campamento, documentos: c.documentos } });
      toast(r.correo === 'enviado' ? 'Enlace nuevo enviado al delegado/a.' : `No se ha podido enviar (${r.correo}).`, r.correo === 'enviado' ? 'info' : 'error');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setReenviando(false);
    }
  };

  return (
    <>
      <PageHeader back={back} title={c.nombre} subtitle={`${c.groupName} · ${tipoCampamento(c)} · ${fechasCampamento(c.desde, c.hasta)} · ${c.lugar} (${c.provincia})`} actions={<EstadoCampamento c={c} />} />
      <div className="flex flex-col gap-4">
        {t && <p className={t.urgente ? 'rounded-xl bg-no-soft p-3.5 text-ui text-no-fg' : 'rounded-xl bg-accent-soft p-3.5 text-ui text-accent-fg'}>{t.texto}.</p>}
        {c.devuelta && (
          <div className="rounded-xl bg-warn-soft p-3.5 text-warn-fg">
            <p className="flex items-center gap-2 text-ui font-semibold">
              <MessageSquareWarning aria-hidden className="size-5" /> Comentario del delegado/a ({fmtDateTime(c.devueltaEn)})
            </p>
            <p className="mt-1 text-ui whitespace-pre-line">{c.comentario}</p>
          </div>
        )}

        <Card className="flex flex-col gap-2 p-4 sm:p-5">
          <h2 className="text-title font-semibold">Seguimiento</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-ui">
            <dt className="text-fg-3">Presentada</dt>
            <dd>
              {fmtDateTime(c.presentadaEn)} por {c.presentadaPor}
              {c.version > 1 && ` (versión ${c.version})`}
            </dd>
            {c.enlace && (
              <>
                <dt className="text-fg-3">Enlace de firma</dt>
                <dd>
                  {c.enlace.correo === 'enviado' ? `Enviado el ${fmtDateTime(c.enlace.enviadoEn)}` : `Sin enviar (${c.enlace.correo})`}
                  {c.enlace.envios > 1 && ` · ${c.enlace.envios} envíos`} · {c.enlace.caducado ? 'caducado' : `válido hasta el ${fmtDateTime(c.enlace.caduca)}`}
                </dd>
              </>
            )}
            {c.estado === 'firmada' && (
              <>
                <dt className="text-fg-3">Permiso firmado</dt>
                <dd>
                  {fmtDateTime(c.firmadaEn)} por {c.firmadaPor}
                </dd>
              </>
            )}
            <dt className="text-fg-3">Carpeta</dt>
            <dd className="break-words">{c.drivePath}</dd>
          </dl>
          <div className="mt-1 flex flex-wrap gap-2">
            {c.estado === 'pendiente' && !c.devuelta && (
              <Button size="sm" icon={<Send aria-hidden className="size-4" />} loading={reenviando} onClick={reenviar}>
                Reenviar enlace al delegado/a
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

        {anteriores.length > 0 && (
          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <h2 className="text-title font-semibold">Versiones anteriores</h2>
            <DocumentosCampamento docs={anteriores} base={`/api/campamentos/${c.id}/documentos`} />
          </Card>
        )}
      </div>
    </>
  );
}
