import { useState } from 'react';
import { Copy, ExternalLink, FileCheck2, Paperclip, PenLine, Send } from 'lucide-react';
import { api, type FirmaEstado, type Submission } from '../../lib/api';
import { TIPOS } from '../../../shared/validation.ts';
import { useApi } from '../../lib/useApi';
import { copyText } from '../../lib/clipboard';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { useSession } from '../../lib/session';
import { Badge, Button, Card, EmptyState, ErrorNote, IconButton, PageHeader, Select, Spinner } from '../../components/ui';
import { toast } from '../../components/Toast';
import { useGroupSelection } from './useGroupSelection';

export default function SubmissionsPage() {
  const { user } = useSession();
  const sel = useGroupSelection();
  return (
    <>
      <PageHeader
        title="Inscripciones recibidas"
        subtitle="Por privacidad, aquí solo aparece el registro técnico. Los documentos están en la unidad compartida del grupo."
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
      {sel.groupId ? <SubmissionList url={`/api/groups/${sel.groupId}/submissions`} /> : sel.loading ? <Spinner /> : null}
    </>
  );
}

export function SubmissionList({ url, showGroup }: { url: string; showGroup?: boolean }) {
  const { data, error, loading, reload } = useApi<{ submissions: Submission[] }>(url);
  // Solo el panel del grupo puede reenviar enlaces de firma.
  const canResend = url.startsWith('/api/groups/');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorNote error={error} />;
  const list = data?.submissions ?? [];
  if (!list.length) return <EmptyState icon={<FileCheck2 />} title="Todavía no hay inscripciones">Cuando una familia envíe el formulario aparecerá aquí.</EmptyState>;
  return (
    <ul className="flex flex-col gap-2">
      {list.map((s) => (
        <Card as="li" key={s.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {s.kind && s.kind !== 'menores' && <Badge tone="live">{TIPOS[s.kind]?.singular ?? s.kind}</Badge>}
              {s.origen === 'papel' && <Badge tone="warn">En papel</Badge>}
              {s.signerRole === 'menor' && <Badge tone="live">Consentimiento del menor</Badge>}
              {s.signerRole === 'tutor' && <Badge tone="live">Firma del otro tutor</Badge>}
              <Badge tone="accent">{s.rama}</Badge>
              <span className="text-ui font-medium">{fmtDateTime(s.submittedAt)}</span>
              {showGroup && <span className="text-ui text-fg-2">· {s.groupName}</span>}
              {s.attachments > 0 && (
                <Badge icon={<Paperclip aria-hidden className="size-3" />}>
                  {s.attachments} {s.attachments === 1 ? 'anexo' : 'anexos'}
                </Badge>
              )}
            </div>
            <p className="mt-1 truncate text-caption text-fg-3">
              {s.drivePath ? `${s.drivePath} · ` : ''}
              {s.origen === 'papel' ? '' : `Copia familia: ${s.mailFamily ?? '—'} · `}Copia grupo: {s.mailGroup ?? '—'}
            </p>
            <p className="truncate font-mono text-caption text-fg-3" title={s.finalSha256}>
              SHA-256 {s.finalSha256}
            </p>
            {s.parentId && <p className="truncate text-caption text-fg-3">De la inscripción {s.parentId.slice(0, 8)}</p>}
            {s.firmas && s.firmas.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1.5">
                {s.firmas.map((f) => (
                  <FirmaRow key={f.rol} f={f} resendUrl={canResend ? `${url}/${s.id}/firmas/${f.rol}/reenviar` : null} onResent={reload} />
                ))}
              </ul>
            )}
          </div>
          <div className="flex shrink-0 gap-1">
            <IconButton label="Copiar huella SHA-256" onClick={async (e) => toast((await copyText(s.finalSha256, e.currentTarget)) ? 'Huella copiada' : 'No se pudo copiar')}>
              <Copy aria-hidden className="size-5" />
            </IconButton>
            {s.driveLink && (
              <a href={s.driveLink} target="_blank" rel="noopener noreferrer" aria-label="Abrir en Google Drive" title="Abrir en Google Drive" className="inline-flex size-11 items-center justify-center rounded-xl text-fg-2 hover:bg-surface-2">
                <ExternalLink aria-hidden className="size-5" />
              </a>
            )}
          </div>
        </Card>
      ))}
    </ul>
  );
}

const QUIEN = { menor: 'Consentimiento del menor', tutor: 'Firma del otro tutor' } as const;

/** Estado de una firma pendiente (menor de 14+ / otro tutor) y botón para reenviar el enlace. */
function FirmaRow({ f, resendUrl, onResent }: { f: FirmaEstado; resendUrl: string | null; onResent: () => void }) {
  const [busy, setBusy] = useState(false);
  const resend = async () => {
    setBusy(true);
    try {
      await api.post(resendUrl!);
      toast('Enlace de firma reenviado');
      onResent();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'No se pudo reenviar', 'error');
    } finally {
      setBusy(false);
    }
  };
  const detalle =
    f.estado === 'firmada'
      ? `firmado el ${fmtDate(f.firmadaEn)}`
      : f.estado === 'caducada'
        ? `el enlace caducó el ${fmtDate(f.caducaEn)}: la familia tiene que volver a enviar la inscripción`
        : `${f.correo === 'error' ? 'no se pudo enviar el correo' : `enlace enviado${f.envios > 1 ? ` (${f.envios} veces)` : ''}`} · vale hasta el ${fmtDate(f.caducaEn)}`;
  return (
    <li className="flex flex-wrap items-center gap-2 text-caption">
      <PenLine aria-hidden className="size-3.5 text-fg-3" />
      <span className="font-medium">{QUIEN[f.rol]}</span>
      <Badge tone={f.estado === 'firmada' ? 'yes' : f.estado === 'caducada' ? 'no' : 'warn'}>
        {f.estado === 'firmada' ? 'Firmada' : f.estado === 'caducada' ? 'Caducada' : 'Pendiente'}
      </Badge>
      <span className="text-fg-3">{detalle}</span>
      {f.estado === 'pendiente' && resendUrl && (
        <Button size="sm" variant="ghost" loading={busy} onClick={resend} icon={<Send aria-hidden className="size-3.5" />}>
          Reenviar
        </Button>
      )}
    </li>
  );
}
