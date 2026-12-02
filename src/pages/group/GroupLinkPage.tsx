import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Download, ExternalLink, Link2, Mail, QrCode, RefreshCw, Search, Send, Share2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { api, apiUrl, type Group } from '../../lib/api';
import { TIPOS, TIPOS_INSCRIPCION, type TipoInscripcion } from '../../../shared/validation.ts';
import { useApi } from '../../lib/useApi';
import { copyText } from '../../lib/clipboard';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { Badge, Button, Card, Dialog, EmptyState, ErrorNote, Input, PageHeader, Segmented, Spinner, Switch, Textarea } from '../../components/ui';
import { toast } from '../../components/Toast';
import { useGroupSelection } from './useGroupSelection';

interface Detail {
  group: Group;
  stats: { total: number; last30: number };
  invitationMessage: string;
  invitationMessages?: Record<TipoInscripcion, string>;
}

/** Para quién es cada enlace (texto de ayuda). */
const PARA: Record<TipoInscripcion, string> = {
  menores: 'Compártelo con las familias para que inscriban a sus hijos e hijas desde el móvil.',
  responsables: 'Para los responsables (scouters) del grupo: firman sus compromisos y la DJP y suben el CNS, Entorno Seguro y sus titulaciones.',
  colaboradores: 'Para las personas que colaboran con el grupo sin ser responsables: firman sus compromisos y la DJP.',
  rutas: 'Para los rutas en opción de servicio: firman sus compromisos y la DJP y suben el CNS y Entorno Seguro.',
};

export default function GroupLinkPage() {
  const sel = useGroupSelection({ autoSelect: false });
  const [params] = useSearchParams();
  if (sel.loading && !sel.groups.length) return <Spinner />;
  if (sel.error) return <ErrorNote error={sel.error} />;
  if (!sel.groups.length) return <EmptyState title="No hay grupos" icon={<QrCode />}>La administración todavía no ha creado ningún grupo.</EmptyState>;

  if (!sel.groupId) return <GroupPicker groups={sel.groups} />;

  // Volver a la lista conservando la búsqueda y el filtro.
  const back = new URLSearchParams(params);
  back.delete('g');
  return (
    <>
      <PageHeader
        back={
          sel.groups.length > 1 ? (
            <Link to={{ search: back.toString() }} className="press inline-flex items-center gap-1 self-start rounded-lg py-1 pe-2 text-ui font-medium text-fg-2 hover:text-fg">
              <ChevronLeft aria-hidden className="size-4" />
              Todos los grupos
            </Link>
          ) : undefined
        }
        title="Enlaces de inscripción"
        subtitle="Hay un enlace distinto para cada tipo de inscripción: menores, responsables, colaboradores y rutas."
      />
      <GroupLink key={sel.groupId} groupId={sel.groupId} />
    </>
  );
}

/* ---------- Lista de grupos (administración) ---------- */

type Filtro = 'todos' | 'activos' | 'pausados' | 'sin_drive';

const normaliza = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function GroupPicker({ groups }: { groups: Group[] }) {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const filtro = (params.get('f') as Filtro) || 'todos';

  const setParam = (k: string, v: string) =>
    setParams(
      (p) => {
        if (v) p.set(k, v);
        else p.delete(k);
        return p;
      },
      { replace: true },
    );

  const counts = {
    activos: groups.filter((g) => g.linkActive).length,
    pausados: groups.filter((g) => !g.linkActive).length,
    sin_drive: groups.filter((g) => !g.driveConfigured).length,
  };
  const terms = normaliza(q).split(/\s+/).filter(Boolean);
  const shown = groups.filter((g) => {
    if (filtro === 'activos' && !g.linkActive) return false;
    if (filtro === 'pausados' && g.linkActive) return false;
    if (filtro === 'sin_drive' && g.driveConfigured) return false;
    const hay = normaliza(`${g.name} ${g.sede} ${g.email}`);
    return terms.every((t) => hay.includes(t));
  });

  const detailSearch = (id: number) => {
    const p = new URLSearchParams(params);
    p.set('g', String(id));
    return p.toString();
  };

  return (
    <>
      <PageHeader title="Enlaces de inscripción" subtitle="Elige un grupo para ver su enlace y su código QR, regenerarlo o enviarlo por correo." />
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center">
        <div className="relative xl:w-96">
          <Search aria-hidden className="pointer-events-none absolute start-3.5 top-3.5 z-10 size-5 text-fg-3" />
          <Input
            label={<span className="sr-only">Buscar grupo</span>}
            type="search"
            placeholder="Buscar por nombre, sede o correo"
            value={q}
            onChange={(e) => setParam('q', e.target.value)}
            className="ps-11"
            autoComplete="off"
            enterKeyHint="search"
          />
        </div>
        <div className="min-w-0 overflow-x-auto [scrollbar-width:none] xl:ms-auto">
          <Segmented<Filtro>
            label="Filtrar grupos"
            value={filtro}
            onChange={(v) => setParam('f', v === 'todos' ? '' : v)}
            options={[
              { value: 'todos', label: 'Todos' },
              { value: 'activos', label: 'Activos', count: counts.activos },
              { value: 'pausados', label: 'Pausados', count: counts.pausados },
              { value: 'sin_drive', label: 'Sin Drive', count: counts.sin_drive },
            ]}
          />
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState title="Ningún grupo coincide" icon={<Search />}>
          Prueba con otra búsqueda o quita el filtro.
        </EmptyState>
      ) : (
        <Card className="overflow-hidden p-0">
          <p className="border-b border-line px-4 py-2.5 text-caption text-fg-3" aria-live="polite">
            {shown.length === groups.length ? `${groups.length} grupos` : `${shown.length} de ${groups.length} grupos`}
          </p>
          <ul className="divide-y divide-line">
            {shown.map((g) => (
              <li key={g.id}>
                <Link
                  to={{ search: detailSearch(g.id) }}
                  className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 sm:gap-4"
                >
                  <span
                    aria-hidden
                    className={
                      'inline-flex size-10 shrink-0 items-center justify-center rounded-xl ' +
                      (g.linkActive ? 'bg-yes-soft text-yes-fg' : 'bg-warn-soft text-warn-fg')
                    }
                  >
                    <Link2 className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{g.name}</span>
                    <span className="block truncate text-caption text-fg-3">{g.sede || g.email}</span>
                    <span className="mt-1.5 flex flex-wrap gap-1.5 sm:hidden">
                      <GroupBadges g={g} />
                    </span>
                  </span>
                  <span className="hidden flex-wrap justify-end gap-1.5 sm:flex">
                    <GroupBadges g={g} />
                  </span>
                  <span className="hidden w-32 shrink-0 text-end md:block">
                    <span className="tabular block font-semibold">{g.submissions ?? 0}</span>
                    <span className="block text-caption text-fg-3">
                      {g.lastSubmissionAt ? `última ${fmtDate(g.lastSubmissionAt)}` : 'inscripciones'}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-fg-3" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function GroupBadges({ g }: { g: Group }) {
  return (
    <>
      <Badge tone={g.linkActive ? 'yes' : 'warn'}>{g.linkActive ? 'Activo' : 'Pausado'}</Badge>
      {!g.driveConfigured && <Badge tone="no">Sin Drive</Badge>}
    </>
  );
}

function GroupLink({ groupId }: { groupId: number }) {
  const { data, setData, error, loading } = useApi<Detail>(`/api/groups/${groupId}`);
  const [params, setParams] = useSearchParams();
  const kind = (TIPOS_INSCRIPCION as string[]).includes(params.get('k') ?? '') ? (params.get('k') as TipoInscripcion) : 'menores';
  const setKind = (k: TipoInscripcion) =>
    setParams(
      (p) => {
        if (k === 'menores') p.delete('k');
        else p.set('k', k);
        return p;
      },
      { replace: true },
    );
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const copyRef = useRef<HTMLButtonElement>(null);

  if (loading && !data) return <Spinner />;
  if (error || !data) return <ErrorNote error={error} />;
  const g = data.group;
  const link = g.links?.[kind] ?? { url: g.linkUrl, active: g.linkActive, rotatedAt: g.linkRotatedAt };
  const tipo = TIPOS[kind];
  const qrBase = apiUrl(`/api/groups/${g.id}/qr?kind=${kind}&v=${encodeURIComponent(link.rotatedAt)}`);

  const setGroup = (group: Group) => setData({ ...data, group });

  const rotate = async () => {
    setBusy('rotate');
    try {
      const r = await api.post<{ group: Group }>(`/api/groups/${g.id}/link/rotate`, { kind });
      setGroup(r.group);
      toast('Enlace regenerado. El anterior ya no funciona.');
      setConfirmRotate(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (active: boolean) => {
    try {
      const r = await api.put<{ group: Group }>(`/api/groups/${g.id}/link`, { active, kind });
      setGroup(r.group);
      toast(active ? 'El enlace vuelve a aceptar inscripciones.' : 'Enlace pausado: nadie podrá inscribirse con él.');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: `Inscripción en ${g.name}`, text: `Inscripción en ${g.name}`, url: link.url });
    } catch {
      /* cancelado */
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0 overflow-x-auto [scrollbar-width:none]">
        <Segmented<TipoInscripcion>
          label="Tipo de inscripción"
          value={kind}
          onChange={setKind}
          options={TIPOS_INSCRIPCION.map((k) => ({ value: k, label: TIPOS[k].nombre }))}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-title font-semibold">{g.name}</h2>
              <p className="text-caption text-fg-3">Inscripción de {tipo.nombre.toLowerCase()}</p>
            </div>
            <Badge tone={link.active ? 'yes' : 'warn'}>{link.active ? 'Aceptando inscripciones' : 'Pausado'}</Badge>
          </div>
          <p className="text-ui text-fg-2">{PARA[kind]}</p>
          {!g.driveConfigured && (
            <p className="rounded-xl bg-warn-soft px-3.5 py-2.5 text-ui text-warn-fg">
              Este grupo aún no tiene unidad compartida de Google Drive. Pide a la administración que la configure: sin ella las inscripciones no se pueden guardar.
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
            <input
              readOnly
              value={link.url}
              aria-label={`Enlace de inscripción de ${tipo.nombre.toLowerCase()}`}
              onFocus={(e) => e.target.select()}
              className="h-12 min-w-0 flex-1 rounded-xl border border-line-strong bg-surface-2 px-3.5 font-mono text-ui"
            />
            <Button
              ref={copyRef}
              variant="primary"
              icon={<Copy aria-hidden className="size-4" />}
              onClick={async () => toast((await copyText(link.url, copyRef.current)) ? 'Enlace copiado' : 'No se pudo copiar: selecciónalo y cópialo a mano.')}
            >
              Copiar
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {typeof navigator.share === 'function' && (
              <Button icon={<Share2 aria-hidden className="size-4" />} onClick={share}>
                Compartir
              </Button>
            )}
            <a href={link.url} target="_blank" rel="noopener noreferrer" className="press inline-flex h-11 items-center gap-2 rounded-xl bg-surface px-4 text-ui font-medium shadow-card hover:bg-surface-2">
              <ExternalLink aria-hidden className="size-4" />
              Abrir formulario
            </a>
            <Button variant="danger" icon={<RefreshCw aria-hidden className="size-4" />} onClick={() => setConfirmRotate(true)}>
              Regenerar enlace
            </Button>
          </div>
          <Switch
            label="Aceptar inscripciones con este enlace"
            description="Desactívalo para pausar las inscripciones sin cambiar el enlace."
            checked={link.active}
            onChange={toggle}
          />
          <p className="text-caption text-fg-3">
            Enlace generado el {fmtDateTime(link.rotatedAt)} · {data.stats.total} inscripciones recibidas en el grupo ({data.stats.last30} en los últimos 30 días)
          </p>
        </Card>

        <SendLinks
          key={kind}
          group={g}
          kind={kind}
          active={link.active}
          defaultMessage={data.invitationMessages?.[kind] ?? data.invitationMessage}
          busy={busy}
          setBusy={setBusy}
        />
      </div>

      <Card className="flex flex-col items-center gap-3 self-start p-4 sm:p-6">
        <h2 className="self-start text-title font-semibold">Código QR</h2>
        <img src={`${qrBase}&size=512`} alt={`Código QR del enlace de inscripción de ${tipo.nombre.toLowerCase()} de ${g.name}`} className="aspect-square w-full max-w-64 rounded-xl bg-white p-2" />
        <p className="text-center text-caption text-fg-3">
          {kind === 'menores' ? 'Para carteles, la web o la reunión de familias.' : `Solo para ${tipo.nombre.toLowerCase()}: no lo publiques en carteles para las familias.`}
        </p>
        <div className="flex w-full gap-2">
          <a href={`${qrBase}&download=1&size=1024`} className="press inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-surface px-3 text-ui font-medium shadow-card hover:bg-surface-2">
            <Download aria-hidden className="size-4" />
            PNG
          </a>
          <a href={`${qrBase}&download=1&format=svg`} className="press inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-surface px-3 text-ui font-medium shadow-card hover:bg-surface-2">
            <Download aria-hidden className="size-4" />
            SVG
          </a>
        </div>
      </Card>

      <Dialog
        open={confirmRotate}
        onClose={() => setConfirmRotate(false)}
        title="¿Regenerar el enlace?"
        description="Se creará un enlace nuevo y el actual dejará de funcionar, también el código QR impreso y los correos ya enviados."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmRotate(false)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={busy === 'rotate'} onClick={rotate}>
              Regenerar
            </Button>
          </>
        }
      >
        <p className="text-ui text-fg-2">
          Solo cambia el enlace de {tipo.nombre.toLowerCase()}. Úsalo si se ha compartido donde no debía. Las inscripciones ya enviadas no se ven afectadas.
        </p>
      </Dialog>
      </div>
    </div>
  );
}

function SendLinks({
  group,
  kind,
  active,
  defaultMessage,
  busy,
  setBusy,
}: {
  group: Group;
  kind: TipoInscripcion;
  active: boolean;
  defaultMessage: string;
  busy: string | null;
  setBusy: (b: string | null) => void;
}) {
  const [emails, setEmails] = useState('');
  const [message, setMessage] = useState(defaultMessage);
  const [error, setError] = useState<unknown>(null);
  const [results, setResults] = useState<{ email: string; sent: boolean }[] | null>(null);
  const count = new Set(emails.split(/[\s,;]+/).filter(Boolean)).size;

  const send = async () => {
    setBusy('send');
    setError(null);
    try {
      const r = await api.post<{ results: { email: string; sent: boolean }[]; sent: number; failed: number }>(`/api/groups/${group.id}/link/send`, { emails, message, kind });
      setResults(r.results);
      toast(r.failed ? `Enviados ${r.sent}; ${r.failed} con error.` : `Enlace enviado a ${r.sent} ${r.sent === 1 ? 'correo' : 'correos'}.`);
      if (!r.failed) setEmails('');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex items-center gap-2">
        <Mail aria-hidden className="size-5 text-accent-fg" />
        <h2 className="text-title font-semibold">Enviar por correo</h2>
      </div>
      <Textarea
        label={kind === 'menores' ? 'Correos de las familias' : `Correos de los ${TIPOS[kind].nombre.toLowerCase()}`}
        hint="Uno por línea o separados por comas. Cada familia recibe su propio correo (nadie ve las direcciones de los demás). No se guardan."
        placeholder={'familia.garcia@gmail.com\nana.lopez@hotmail.com'}
        value={emails}
        onChange={(e) => setEmails(e.target.value)}
        rows={4}
        disabled={!active}
      />
      <Textarea label="Mensaje" value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={2000} disabled={!active} />
      <ErrorNote error={error} />
      {results && results.some((r) => !r.sent) && (
        <p className="text-caption text-no-fg">Sin enviar: {results.filter((r) => !r.sent).map((r) => r.email).join(', ')}</p>
      )}
      <Button variant="primary" className="self-start" icon={<Send aria-hidden className="size-4" />} loading={busy === 'send'} disabled={!count || !active} onClick={send}>
        {count ? `Enviar a ${count} ${count === 1 ? 'correo' : 'correos'}` : 'Enviar'}
      </Button>
    </Card>
  );
}
