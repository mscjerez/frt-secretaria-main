import { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import type { Parametros, Rama } from '../../../shared/validation.ts';
import { api, type General, type Settings } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { Badge, Button, Card, ErrorNote, Input, PageHeader, Select, Spinner, Switch, Textarea } from '../../components/ui';
import { toast } from '../../components/Toast';

interface System {
  mailEnabled: boolean;
  driveMode: 'google' | 'local' | 'none';
  serviceAccount: string | null;
  ronda: string;
}

const listToText = (l: string[]) => l.join('\n');
const textToList = (t: string) => t.split(/\n|,/).map((s) => s.trim()).filter(Boolean);

export default function SettingsPage() {
  const { data, error, loading, setData } = useApi<Settings>('/api/admin/settings');
  const system = useApi<System>('/api/admin/system');
  const [p, setP] = useState<Parametros | null>(null);
  const [g, setG] = useState<General | null>(null);
  const [sexos, setSexos] = useState('');
  const [sangre, setSangre] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);

  useEffect(() => {
    if (!data) return;
    setP(data.parametros);
    setG(data.general);
    setSexos(listToText(data.parametros.sexos));
    setSangre(listToText(data.parametros.gruposSanguineos));
  }, [data]);

  if (loading && !data) return <Spinner />;
  if (error || !p || !g) return <ErrorNote error={error} />;

  const setRama = (i: number, patch: Partial<Rama>) => setP({ ...p, ramas: p.ramas.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  const save = async () => {
    setBusy(true);
    setSaveError(null);
    try {
      const r = await api.put<Settings>('/api/admin/settings', {
        parametros: { ...p, sexos: textToList(sexos), gruposSanguineos: textToList(sangre) },
        general: g,
      });
      setData(r);
      toast('Parámetros guardados');
    } catch (e) {
      setSaveError(e);
    } finally {
      setBusy(false);
    }
  };

  const s = system.data;
  return (
    <>
      <PageHeader
        title="Parámetros"
        subtitle="Valores que usa el formulario de inscripción y el guardado de documentos."
        actions={
          <Button variant="primary" icon={<Save aria-hidden className="size-4" />} loading={busy} onClick={save}>
            Guardar cambios
          </Button>
        }
      />
      <div className="flex flex-col gap-4">
        <ErrorNote error={saveError} />

        <Card className="flex flex-col gap-4 p-4 sm:p-6">
          <h2 className="text-title font-semibold">Ramas y edades</h2>
          <p className="text-ui text-fg-2">El formulario solo deja elegir una rama si la edad del menor está dentro de la franja (ambos extremos incluidos).</p>
          <ul className="flex flex-col gap-3">
            {p.ramas.map((r, i) => (
              <li key={i} className="grid grid-cols-2 items-end gap-3 rounded-xl bg-surface-2 p-3 sm:grid-cols-[1fr_110px_110px_auto_auto]">
                <div className="col-span-2 sm:col-span-1">
                  <Input label="Rama" value={r.nombre} onChange={(e) => setRama(i, { nombre: e.target.value })} />
                </div>
                <Input label="Edad mínima" type="number" min={0} max={25} value={r.edadMin} onChange={(e) => setRama(i, { edadMin: Number(e.target.value) })} />
                <Input label="Edad máxima" type="number" min={0} max={25} value={r.edadMax} onChange={(e) => setRama(i, { edadMax: Number(e.target.value) })} />
                <div className="pb-2">
                  <Switch label="Activa" checked={r.activa} onChange={(v) => setRama(i, { activa: v })} />
                </div>
                <Button variant="ghost" icon={<Trash2 aria-hidden className="size-4" />} onClick={() => setP({ ...p, ramas: p.ramas.filter((_, j) => j !== i) })}>
                  <span className="sm:sr-only">Quitar</span>
                </Button>
              </li>
            ))}
          </ul>
          <Button
            className="self-start"
            icon={<Plus aria-hidden className="size-4" />}
            onClick={() => setP({ ...p, ramas: [...p.ramas, { id: '', nombre: '', edadMin: 0, edadMax: 0, activa: true }] })}
          >
            Añadir rama
          </Button>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Edad que se usa para validar la rama" value={p.edadReferencia} onChange={(e) => setP({ ...p, edadReferencia: e.target.value as Parametros['edadReferencia'] })}>
              <option value="hoy">La que tiene el día de la inscripción</option>
              <option value="fin_anio">La que cumple a 31 de diciembre del año en curso</option>
            </Select>
            <Input
              label="DNI obligatorio a partir de (años)"
              type="number"
              min={0}
              max={18}
              value={p.edadDniObligatorio}
              onChange={(e) => setP({ ...p, edadDniObligatorio: Number(e.target.value) })}
            />
          </div>
          <Input label="Ronda" placeholder={`Automática (${data?.ronda})`} value={p.ronda} onChange={(e) => setP({ ...p, ronda: e.target.value })} hint="Déjalo vacío para calcularla sola: de septiembre a agosto." />
        </Card>

        <Card className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
          <h2 className="text-title font-semibold sm:col-span-2">Listas del formulario</h2>
          <Textarea label="Opciones de «Sexo»" hint="Una por línea." rows={4} value={sexos} onChange={(e) => setSexos(e.target.value)} />
          <Textarea label="Grupos sanguíneos" hint="Uno por línea." rows={4} value={sangre} onChange={(e) => setSangre(e.target.value)} />
        </Card>

        <Card className="flex flex-col gap-4 p-4 sm:p-6">
          <h2 className="text-title font-semibold">Guardado y correos</h2>
          <Input
            label="Ruta por defecto en la unidad compartida"
            value={g.rutaPorDefecto}
            onChange={(e) => setG({ ...g, rutaPorDefecto: e.target.value })}
            hint="Se usa en los grupos sin ruta propia. Variables: {ronda}, {rama}, {anio}, {grupo}."
          />
          <Input
            label="Nombre del archivo PDF"
            value={g.nombreArchivo}
            onChange={(e) => setG({ ...g, nombreArchivo: e.target.value })}
            hint="Sin «.pdf». Variables: {nombre}, {apellidos}, {rama}, {ronda}, {grupo}, {fecha}, {id}."
          />
          <Textarea label="Mensaje por defecto al enviar el enlace a las familias" rows={3} value={g.mensajeInvitacion} onChange={(e) => setG({ ...g, mensajeInvitacion: e.target.value })} />
        </Card>

        {s && (
          <Card className="flex flex-col gap-3 p-4 sm:p-6">
            <h2 className="text-title font-semibold">Estado del servidor</h2>
            <p className="flex flex-wrap items-center gap-2 text-ui">
              Correo: <Badge tone={s.mailEnabled ? 'yes' : 'no'}>{s.mailEnabled ? 'SMTP configurado' : 'Sin SMTP'}</Badge>
            </p>
            <p className="flex flex-wrap items-center gap-2 text-ui">
              Google Drive:{' '}
              <Badge tone={s.driveMode === 'google' ? 'yes' : s.driveMode === 'local' ? 'warn' : 'no'}>
                {s.driveMode === 'google' ? 'Cuenta de servicio' : s.driveMode === 'local' ? 'Modo local (solo desarrollo)' : 'Sin configurar'}
              </Badge>
            </p>
            {s.serviceAccount && (
              <p className="text-caption text-fg-2">
                Añade <strong className="font-mono">{s.serviceAccount}</strong> como «Gestor de contenido» en la unidad compartida de cada grupo.
              </p>
            )}
            <p className="text-caption text-fg-3">El SMTP y las credenciales de Google se configuran en el archivo .env del servidor.</p>
          </Card>
        )}
      </div>
    </>
  );
}
