import { useState } from 'react';
import { useApi } from '../../lib/useApi';
import { fmtDateTime } from '../../lib/format';
import { Card, ErrorNote, PageHeader, Segmented, Spinner } from '../../components/ui';
import { SubmissionList } from '../group/SubmissionsPage';

const ACTIONS: Record<string, string> = {
  login: 'Inicio de sesión',
  totp_enrolled: 'Activó Google Authenticator',
  password_set: 'Eligió contraseña',
  password_changed: 'Cambió la contraseña',
  group_created: 'Creó un grupo',
  group_updated: 'Editó un grupo',
  group_deleted: 'Borró un grupo',
  user_created: 'Dio de alta un usuario',
  user_updated: 'Editó un usuario',
  user_deleted: 'Borró un usuario',
  user_password_link: 'Envió enlace de contraseña',
  user_totp_reset: 'Reinició el 2FA de un usuario',
  settings_updated: 'Cambió los parámetros',
  link_rotated: 'Regeneró el enlace',
  link_enabled: 'Activó el enlace',
  link_disabled: 'Pausó el enlace',
  link_sent: 'Envió el enlace por correo',
};

interface Entry {
  id: number;
  at: string;
  userEmail: string | null;
  action: string;
  detail: string;
  groupName: string | null;
}

export default function LogPage() {
  const [tab, setTab] = useState<'subs' | 'audit'>('subs');
  return (
    <>
      <PageHeader title="Registro" subtitle="Inscripciones recibidas en todos los grupos y actividad de la plataforma." />
      <div className="mb-4 max-w-sm">
        <Segmented
          label="Tipo de registro"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'subs', label: 'Inscripciones' },
            { value: 'audit', label: 'Actividad' },
          ]}
        />
      </div>
      {tab === 'subs' ? <SubmissionList url="/api/admin/submissions" showGroup /> : <Audit />}
    </>
  );
}

function Audit() {
  const { data, error, loading } = useApi<{ entries: Entry[] }>('/api/admin/audit');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorNote error={error} />;
  return (
    <Card className="divide-y divide-line">
      {data?.entries.map((e) => (
        <div key={e.id} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4">
          <span className="tabular w-40 shrink-0 text-caption text-fg-3">{fmtDateTime(e.at)}</span>
          <span className="text-ui">
            <strong className="font-medium">{e.userEmail ?? 'Sistema'}</strong> · {ACTIONS[e.action] ?? e.action}
            {e.groupName ? ` · ${e.groupName}` : ''}
            {e.detail ? <span className="text-fg-3"> · {e.detail}</span> : null}
          </span>
        </div>
      ))}
    </Card>
  );
}
