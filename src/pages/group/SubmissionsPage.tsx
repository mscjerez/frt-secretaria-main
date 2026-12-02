import { Copy, ExternalLink, FileCheck2, Paperclip } from 'lucide-react';
import type { Submission } from '../../lib/api';
import { TIPOS } from '../../../shared/validation.ts';
import { useApi } from '../../lib/useApi';
import { copyText } from '../../lib/clipboard';
import { fmtDateTime } from '../../lib/format';
import { useSession } from '../../lib/session';
import { Badge, Card, EmptyState, ErrorNote, IconButton, PageHeader, Select, Spinner } from '../../components/ui';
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
  const { data, error, loading } = useApi<{ submissions: Submission[] }>(url);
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
              {s.drivePath ? `${s.drivePath} · ` : ''}Copia familia: {s.mailFamily ?? '—'} · Copia grupo: {s.mailGroup ?? '—'}
            </p>
            <p className="truncate font-mono text-caption text-fg-3" title={s.finalSha256}>
              SHA-256 {s.finalSha256}
            </p>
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
