import { useState } from 'react';
import { Building2, HardDrive, Link2, Pencil, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { api, type Group } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { Badge, Button, Card, Dialog, EmptyState, ErrorNote, Input, PageHeader, Spinner, Switch } from '../../components/ui';
import { toast } from '../../components/Toast';

type Form = { name: string; sede: string; email: string; driveId: string; drivePath: string; active: boolean };
const empty: Form = { name: '', sede: '', email: '', driveId: '', drivePath: '', active: true };

export default function GroupsPage() {
  const { data, error, loading, reload } = useApi<{ groups: Group[] }>('/api/admin/groups');
  const [editing, setEditing] = useState<Group | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Group | null>(null);

  return (
    <>
      <PageHeader
        title="Grupos"
        subtitle="Cada grupo tiene su enlace de inscripción, su correo para las copias y su unidad compartida de Google Drive."
        actions={
          <Button variant="primary" icon={<Plus aria-hidden className="size-4" />} onClick={() => setEditing('new')}>
            Nuevo grupo
          </Button>
        }
      />
      {loading && !data ? (
        <Spinner />
      ) : error ? (
        <ErrorNote error={error} />
      ) : !data?.groups.length ? (
        <EmptyState icon={<Building2 />} title="Aún no hay grupos" action={<Button variant="primary" onClick={() => setEditing('new')}>Crear el primero</Button>}>
          Crea los grupos scouts de la Delegación para que puedan recibir inscripciones.
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {data.groups.map((g) => (
            <Card as="li" key={g.id} className="flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-title font-semibold">{g.name}</h2>
                  <p className="text-caption text-fg-3">{g.sede || 'Sin sede'}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {!g.active && <Badge tone="warn">Inactivo</Badge>}
                  {g.active && !g.linkActive && <Badge tone="warn">Enlace pausado</Badge>}
                </div>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-caption">
                <dt className="text-fg-3">Correo copias</dt>
                <dd className="truncate">{g.email || <span className="text-no-fg">Sin configurar</span>}</dd>
                <dt className="text-fg-3">Unidad Drive</dt>
                <dd className="truncate font-mono">{g.driveId || <span className="font-sans text-no-fg">Sin configurar</span>}</dd>
                <dt className="text-fg-3">Ruta</dt>
                <dd className="truncate font-mono">{g.drivePath || <span className="font-sans text-fg-3">Por defecto</span>}</dd>
                <dt className="text-fg-3">Usuarios</dt>
                <dd>
                  {g.users} · {g.submissions} inscripciones
                </dd>
              </dl>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" icon={<Pencil aria-hidden className="size-4" />} onClick={() => setEditing(g)}>
                  Editar
                </Button>
                <Link to={`/grupo?g=${g.id}`} className="press inline-flex h-9 items-center gap-1.5 rounded-lg bg-surface px-3 text-ui font-medium shadow-card hover:bg-surface-2">
                  <Link2 aria-hidden className="size-4" />
                  Enlace y QR
                </Link>
                <DriveCheck group={g} />
                <Button size="sm" variant="ghost" icon={<Trash2 aria-hidden className="size-4" />} onClick={() => setDeleting(g)}>
                  Borrar
                </Button>
              </div>
            </Card>
          ))}
        </ul>
      )}

      {editing && <GroupDialog group={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} />}

      <Dialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`¿Borrar ${deleting?.name}?`}
        description="Su enlace dejará de funcionar y sus usuarios no podrán entrar. Los documentos de Google Drive no se tocan."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                try {
                  await api.del(`/api/admin/groups/${deleting!.id}`);
                  toast('Grupo borrado');
                  setDeleting(null);
                  void reload();
                } catch (e) {
                  toast(e instanceof Error ? e.message : String(e), 'error');
                }
              }}
            >
              Borrar grupo
            </Button>
          </>
        }
      >
        <p className="text-ui text-fg-2">Si solo quieres pausarlo, edítalo y desactívalo.</p>
      </Dialog>
    </>
  );
}

function DriveCheck({ group }: { group: Group }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      loading={busy}
      icon={<HardDrive aria-hidden className="size-4" />}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await api.post<{ ok: boolean; name?: string; error?: string; samplePath: string }>(`/api/admin/groups/${group.id}/drive-check`);
          toast(r.ok ? `Drive correcto: «${r.name}». Ruta de ejemplo: ${r.samplePath}` : `Drive: ${r.error}`, r.ok ? 'info' : 'error');
        } catch (e) {
          toast(e instanceof Error ? e.message : String(e), 'error');
        } finally {
          setBusy(false);
        }
      }}
    >
      Probar Drive
    </Button>
  );
}

function GroupDialog({ group, onClose, onSaved }: { group: Group | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<Form>(
    group ? { name: group.name, sede: group.sede, email: group.email, driveId: group.driveId ?? '', drivePath: group.drivePath ?? '', active: group.active } : empty,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      // Acepta pegar la URL completa de la unidad compartida.
      const driveId = f.driveId.trim().replace(/^.*\/folders\/([^/?#]+).*$/, '$1');
      if (group) await api.put(`/api/admin/groups/${group.id}`, { ...f, driveId });
      else await api.post('/api/admin/groups', { ...f, driveId });
      toast(group ? 'Grupo guardado' : 'Grupo creado');
      onSaved();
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
      title={group ? 'Editar grupo' : 'Nuevo grupo'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" loading={busy} onClick={save}>
            Guardar
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={(e) => (e.preventDefault(), void save())}>
        <Input label="Nombre del grupo" required value={f.name} onChange={set('name')} placeholder="Grupo Scout Asidonia 123" data-autofocus />
        <Input label="Sede" value={f.sede} onChange={set('sede')} placeholder="Parroquia de San Juan" />
        <Input label="Correo del grupo" type="email" value={f.email} onChange={set('email')} hint="Recibe una copia de cada inscripción firmada." />
        <Input
          label="Unidad compartida (ID o URL)"
          value={f.driveId}
          onChange={set('driveId')}
          hint="Abre la unidad en Google Drive y copia la URL. La cuenta de servicio debe ser «Gestor de contenido» de la unidad."
        />
        <Input
          label="Ruta de guardado"
          value={f.drivePath}
          onChange={set('drivePath')}
          placeholder="Inscripciones/{ronda}/{rama}"
          hint="Carpetas dentro de la unidad, separadas por «/». Variables: {ronda}, {rama}, {anio}, {grupo}. Vacío = ruta por defecto."
        />
        <Switch label="Grupo activo" description="Si está inactivo, su enlace no admite inscripciones y sus usuarios no pueden entrar." checked={f.active} onChange={(v) => setF({ ...f, active: v })} />
        <ErrorNote error={error} />
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
