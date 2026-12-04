import { useState } from 'react';
import { KeyRound, Pencil, Plus, ShieldOff, Trash2, UserRound } from 'lucide-react';
import { api, type Group, type User } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { copyText } from '../../lib/clipboard';
import { fmtDateTime } from '../../lib/format';
import { useSession } from '../../lib/session';
import { Badge, Button, Card, Dialog, EmptyState, ErrorNote, Input, PageHeader, Select, Spinner, Switch } from '../../components/ui';
import { toast } from '../../components/Toast';

export default function UsersPage() {
  const { user: me } = useSession();
  const { data, error, loading, reload } = useApi<{ users: User[] }>('/api/admin/users');
  const groups = useApi<{ groups: Group[] }>('/api/admin/groups');
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [confirm, setConfirm] = useState<{ user: User; action: 'delete' | 'reset2fa' } | null>(null);
  const [manualLink, setManualLink] = useState<string | null>(null);

  const invite = async (u: User) => {
    try {
      const r = await api.post<{ sent: boolean; url?: string; error?: string }>(`/api/admin/users/${u.id}/invite`);
      if (r.sent) toast(u.hasPassword ? 'Enlace para cambiar la contraseña enviado.' : 'Invitación reenviada.');
      else setManualLink(r.url ?? null);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  const doConfirm = async () => {
    if (!confirm) return;
    try {
      if (confirm.action === 'delete') await api.del(`/api/admin/users/${confirm.user.id}`);
      else await api.post(`/api/admin/users/${confirm.user.id}/reset-2fa`);
      toast(confirm.action === 'delete' ? 'Usuario borrado' : 'Verificación en dos pasos reiniciada. La configurará en su próximo acceso.');
      setConfirm(null);
      void reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  return (
    <>
      <PageHeader
        title="Usuarios"
        subtitle="Administración (con Google Authenticator) y personas de cada grupo (con código por correo)."
        actions={
          <Button variant="primary" icon={<Plus aria-hidden className="size-4" />} onClick={() => setEditing('new')}>
            Nuevo usuario
          </Button>
        }
      />
      {loading && !data ? (
        <Spinner />
      ) : error ? (
        <ErrorNote error={error} />
      ) : !data?.users.length ? (
        <EmptyState icon={<UserRound />} title="No hay usuarios" />
      ) : (
        <ul className="flex flex-col gap-2">
          {data.users.map((u) => (
            <Card as="li" key={u.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-ui font-semibold">{u.name || u.email}</span>
                  <Badge tone={u.role === 'group' ? 'neutral' : 'accent'}>{u.role === 'admin' ? 'Administración' : u.role === 'gestor' ? 'Secretaría' : u.role === 'animacion' ? 'Animación pedagógica' : u.groupName}</Badge>
                  {!u.active && <Badge tone="no">Desactivado</Badge>}
                  {!u.hasPassword && <Badge tone="warn">Invitación pendiente</Badge>}
                  {u.role === 'admin' && u.hasPassword && !u.totpEnabled && <Badge tone="warn">Sin 2FA aún</Badge>}
                </div>
                <p className="truncate text-caption text-fg-3">
                  {u.email} · Último acceso: {fmtDateTime(u.lastLoginAt)}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" icon={<Pencil aria-hidden className="size-4" />} onClick={() => setEditing(u)}>
                  Editar
                </Button>
                <Button size="sm" icon={<KeyRound aria-hidden className="size-4" />} onClick={() => invite(u)}>
                  {u.hasPassword ? 'Enviar cambio de clave' : 'Reenviar invitación'}
                </Button>
                {u.role === 'admin' && u.totpEnabled && u.id !== me?.id && (
                  <Button size="sm" variant="ghost" icon={<ShieldOff aria-hidden className="size-4" />} onClick={() => setConfirm({ user: u, action: 'reset2fa' })}>
                    Reiniciar 2FA
                  </Button>
                )}
                {u.id !== me?.id && (
                  <Button size="sm" variant="ghost" icon={<Trash2 aria-hidden className="size-4" />} onClick={() => setConfirm({ user: u, action: 'delete' })}>
                    Borrar
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </ul>
      )}

      {editing && (
        <UserDialog
          user={editing === 'new' ? null : editing}
          groups={groups.data?.groups ?? []}
          isSelf={editing !== 'new' && editing.id === me?.id}
          onClose={() => setEditing(null)}
          onSaved={(link) => {
            setEditing(null);
            if (link) setManualLink(link);
            void reload();
          }}
        />
      )}

      <Dialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={confirm?.action === 'delete' ? `¿Borrar a ${confirm.user.email}?` : '¿Reiniciar la verificación en dos pasos?'}
        description={
          confirm?.action === 'delete'
            ? 'Perderá el acceso a la plataforma.'
            : 'Úsalo si ha perdido el móvil. En su próximo acceso tendrá que escanear un QR nuevo con Google Authenticator.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={doConfirm}>
              {confirm?.action === 'delete' ? 'Borrar' : 'Reiniciar'}
            </Button>
          </>
        }
      />

      <Dialog open={Boolean(manualLink)} onClose={() => setManualLink(null)} title="No se pudo enviar el correo" description="Comparte este enlace con la persona por otro medio. Solo se muestra ahora.">
        <div className="flex flex-col gap-3">
          <p className="rounded-xl bg-surface-2 p-3 font-mono text-caption break-all">{manualLink}</p>
          <Button
            variant="primary"
            onClick={async (e) => {
              toast((await copyText(manualLink ?? '', e.currentTarget)) ? 'Enlace copiado' : 'No se pudo copiar');
            }}
          >
            Copiar enlace
          </Button>
        </div>
      </Dialog>
    </>
  );
}

function UserDialog({ user, groups, isSelf, onClose, onSaved }: { user: User | null; groups: Group[]; isSelf: boolean; onClose: () => void; onSaved: (manualLink?: string) => void }) {
  const [f, setF] = useState({
    email: user?.email ?? '',
    name: user?.name ?? '',
    role: user?.role ?? 'group',
    groupId: user?.groupId ?? groups[0]?.id ?? null,
    active: user?.active ?? true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (user) {
        await api.put(`/api/admin/users/${user.id}`, f);
        toast('Usuario guardado');
        onSaved();
      } else {
        const r = await api.post<{ invite: { sent: boolean; url?: string } }>('/api/admin/users', f);
        toast(r.invite.sent ? 'Usuario creado. Le hemos enviado un correo para elegir su contraseña.' : 'Usuario creado, pero no se pudo enviar el correo.');
        onSaved(r.invite.sent ? undefined : r.invite.url);
      }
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
      title={user ? 'Editar usuario' : 'Nuevo usuario'}
      description={user ? undefined : 'Recibirá un correo para elegir su contraseña.'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" loading={busy} onClick={save}>
            {user ? 'Guardar' : 'Crear e invitar'}
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={(e) => (e.preventDefault(), void save())}>
        <Input label="Correo" type="email" required disabled={Boolean(user)} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} data-autofocus />
        <Input label="Nombre" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Select label="Tipo de acceso" value={f.role} disabled={isSelf} onChange={(e) => setF({ ...f, role: e.target.value as User['role'] })}>
          <option value="group">Grupo (código por correo)</option>
          <option value="gestor">Secretaría: da el OK a los papeles de los campamentos (código por correo)</option>
          <option value="animacion">Animación pedagógica: da el OK a las programaciones (código por correo)</option>
          <option value="admin">Administración (Google Authenticator)</option>
        </Select>
        {f.role === 'group' && (
          <Select label="Grupo" value={f.groupId ?? ''} onChange={(e) => setF({ ...f, groupId: Number(e.target.value) })}>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
        )}
        {user && !isSelf && <Switch label="Acceso activo" checked={f.active} onChange={(v) => setF({ ...f, active: v })} />}
        <ErrorNote error={error} />
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
