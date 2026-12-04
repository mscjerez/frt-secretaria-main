/**
 * Página del enlace que recibe el delegado/a por correo: revisa los documentos que ha presentado el
 * grupo (se leen de Drive) y, si están bien, firma el permiso de campamento; si falta algo, lo devuelve
 * con un comentario. El enlace llegó a su correo: no se pide código.
 */
import { useRef, useState } from 'react';
import { useParams } from 'react-router';
import { CircleCheck, Download, Link2Off, MessageSquareWarning, PenLine, Undo2 } from 'lucide-react';
import { api, ApiError, base64ToBytes, type CampamentoFila } from '../../lib/api';
import { downloadBytes, fmtDateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { Label, Section } from '../../components/form';
import { DocumentosCampamento, fechasCampamento, tipoEnFrase } from '../../components/campamento';
import { PdfViewer } from '../../components/PdfViewer';
import { SignaturePad, type SignaturePadHandle } from '../../components/SignaturePad';
import { Button, Card, Dialog, ErrorNote, Input, Spinner, Textarea } from '../../components/ui';
import { Shell } from '../family/layout';

interface Info {
  campamento: CampamentoFila;
  firmante: { nombre: string; dni: string; cargo: string };
}
type Paso = 'revisar' | 'firmar' | { firmado: { pdf: Uint8Array; filename: string; finalHash: string; correo: string } } | 'devuelta';

export default function CampamentoFirmaPage() {
  const { token = '' } = useParams();
  const { data, error } = useApi<Info>(`/api/campamento/${token}`);
  const [paso, setPaso] = useState<Paso>('revisar');

  if (error) {
    const code = error instanceof ApiError ? error.code : '';
    return (
      <Shell title="Permiso de campamento">
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <Link2Off aria-hidden className="size-12 text-fg-3" />
          <h1 className="text-heading font-semibold">{code === 'link_used' ? 'Esta solicitud ya no está pendiente' : code === 'link_expired' ? 'El enlace ha caducado' : 'Enlace no válido'}</h1>
          <p className="max-w-md text-ui text-fg-2">{error instanceof Error ? error.message : String(error)}</p>
        </Card>
      </Shell>
    );
  }
  if (!data) return <Spinner />;
  const c = data.campamento;

  if (paso === 'devuelta') {
    return (
      <Shell title="Permiso de campamento" groupName={c.groupName}>
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <Undo2 aria-hidden className="size-12 text-warn-fg" />
          <h1 className="text-heading font-semibold">Solicitud devuelta al grupo</h1>
          <p className="max-w-md text-ui text-fg-2">Le hemos enviado tu comentario. Cuando la corrija y la vuelva a presentar te llegará un enlace nuevo. Este ya no sirve.</p>
        </Card>
      </Shell>
    );
  }
  if (typeof paso === 'object') {
    const f = paso.firmado;
    return (
      <Shell title="Permiso de campamento" groupName={c.groupName}>
        <Card className="flex flex-col items-center gap-4 p-6 text-center sm:p-10">
          <CircleCheck aria-hidden className="size-14 text-yes" />
          <h1 className="text-heading font-bold">Permiso firmado</h1>
          <p className="max-w-md text-body text-fg-2">
            Está guardado en la carpeta del campamento, en la unidad del grupo.{' '}
            {f.correo === 'enviado' ? 'Se lo hemos enviado al grupo por correo.' : 'No se ha podido enviar al grupo por correo: descárgalo y envíaselo.'}
          </p>
          <Button variant="primary" icon={<Download aria-hidden className="size-4" />} onClick={() => downloadBytes(f.pdf, f.filename)}>
            Descargar el permiso
          </Button>
          <p className="w-full max-w-md break-all rounded-xl bg-surface-2 p-3 text-start text-caption text-fg-2">
            <strong>Huella SHA-256:</strong> <span className="font-mono">{f.finalHash}</span>
          </p>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell title="Permiso de campamento" groupName={c.groupName}>
      <Card className="flex flex-col gap-1 p-4 sm:p-6">
        <h1 className="text-heading font-bold">{c.nombre}</h1>
        <p className="text-ui text-fg-2">
          {c.groupName} · campamento de {tipoEnFrase(c)} · {fechasCampamento(c.desde, c.hasta)}
        </p>
        <p className="text-ui text-fg-2">
          {c.lugar} ({c.provincia})
        </p>
        <p className="mt-1 text-caption text-fg-3">
          Presentada el {fmtDateTime(c.presentadaEn)} por {c.presentadaPor}
          {c.version > 1 && ` · versión ${c.version} (corregida tras una devolución)`} · enlace válido hasta el {fmtDateTime(c.enlace?.caduca)}
        </p>
      </Card>
      {paso === 'revisar' ? (
        <Revisar token={token} c={c} onFirmar={() => (setPaso('firmar'), window.scrollTo({ top: 0 }))} onDevuelta={() => setPaso('devuelta')} />
      ) : (
        <Firmar token={token} firmante={data.firmante} onBack={() => setPaso('revisar')} onDone={(firmado) => (setPaso({ firmado }), window.scrollTo({ top: 0 }))} />
      )}
    </Shell>
  );
}

function Revisar({ token, c, onFirmar, onDevuelta }: { token: string; c: CampamentoFila; onFirmar: () => void; onDevuelta: () => void }) {
  const [devolver, setDevolver] = useState(false);
  const [comentario, setComentario] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const enviarDevolucion = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/api/campamento/${token}/devolver`, { comentario });
      onDevuelta();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Section title="1. Revisa la documentación" description="Ábrelos uno a uno. Son los que ha firmado el jefe/a de grupo, guardados en la unidad del grupo.">
        <DocumentosCampamento docs={c.documentos ?? []} base={`/api/campamento/${token}/documentos`} />
      </Section>
      <Section title="2. ¿Está todo correcto?">
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="primary" size="lg" icon={<PenLine aria-hidden className="size-5" />} onClick={onFirmar}>
            Sí, firmar el permiso
          </Button>
          <Button size="lg" icon={<MessageSquareWarning aria-hidden className="size-5" />} onClick={() => setDevolver(true)}>
            No, devolver al grupo
          </Button>
        </div>
      </Section>
      <Dialog
        open={devolver}
        onClose={() => setDevolver(false)}
        title="Devolver al grupo"
        description="El grupo recibirá un correo con tu comentario y verá la solicitud como devuelta. Cuando la corrija, te llegará un enlace nuevo."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDevolver(false)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={busy} disabled={comentario.trim().length < 5} onClick={enviarDevolucion}>
              Devolver
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Textarea label="¿Qué hay que corregir o qué falta?" rows={5} maxLength={2000} value={comentario} onChange={(e) => setComentario(e.target.value)} data-autofocus />
          <ErrorNote error={error} />
        </div>
      </Dialog>
    </>
  );
}

function Firmar({
  token,
  firmante,
  onBack,
  onDone,
}: {
  token: string;
  firmante: Info['firmante'];
  onBack: () => void;
  onDone: (f: { pdf: Uint8Array; filename: string; finalHash: string; correo: string }) => void;
}) {
  const [nombre, setNombre] = useState(firmante.nombre);
  const [dni, setDni] = useState(firmante.dni);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<Uint8Array | null>(null);
  const [vacia, setVacia] = useState(true);
  const [busy, setBusy] = useState<'' | 'previa' | 'firma'>('');
  const [error, setError] = useState<unknown>(null);
  const pad = useRef<SignaturePadHandle>(null);

  const llamar = async <T,>(tipo: 'previa' | 'firma', fn: () => Promise<T>) => {
    setBusy(tipo);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ApiError && e.data?.errors) setErrors(e.data.errors as Record<string, string>);
      setError(e);
      return null;
    } finally {
      setBusy('');
    }
  };

  const verPermiso = async () => {
    setErrors({});
    const r = await llamar('previa', () => api.post<{ pdf: string }>(`/api/campamento/${token}/permiso`, { nombre, dni }));
    if (r) setPreview(base64ToBytes(r.pdf));
  };

  const firmar = async () => {
    const e: Record<string, string> = {};
    if (!nombre.trim()) e.nombre = 'Escribe tu nombre y apellidos.';
    if (!dni.trim()) e.dni = 'Escribe tu DNI/NIE.';
    if (vacia) e.firma = 'Firma en el recuadro.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const signature = pad.current?.toPng();
    const r = await llamar('firma', () => api.post<{ pdf: string; filename: string; finalHash: string; correo: string }>(`/api/campamento/${token}/firmar`, { nombre, dni, signature }));
    if (r) onDone({ ...r, pdf: base64ToBytes(r.pdf) });
  };

  return (
    <Section title="Firma del permiso de campamento" description={`El permiso está relleno con los datos de la solicitud. Firmas como ${firmante.cargo || 'delegado/a'} de la Delegación Diocesana.`}>
      <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
        <Input label={<Label required>Nombre y apellidos</Label>} value={nombre} error={errors.nombre} onChange={(e) => setNombre(e.target.value)} />
        <Input label={<Label required>DNI/NIE</Label>} autoCapitalize="characters" value={dni} error={errors.dni} onChange={(e) => setDni(e.target.value)} />
      </div>
      <Button className="self-start" loading={busy === 'previa'} onClick={verPermiso}>
        Ver el permiso antes de firmar
      </Button>
      <SignaturePad ref={pad} onChange={setVacia} disabled={busy === 'firma'} error={errors.firma} />
      <ErrorNote error={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={onBack} disabled={busy === 'firma'}>
          Volver a los documentos
        </Button>
        <Button variant="primary" size="lg" icon={<PenLine aria-hidden className="size-5" />} loading={busy === 'firma'} onClick={firmar}>
          Firmar el permiso
        </Button>
      </div>
      <Dialog open={Boolean(preview)} onClose={() => setPreview(null)} wide title="Permiso de campamento" description="Sin firmar todavía.">
        {preview && <PdfViewer data={preview} className="-mx-3 rounded-xl bg-surface-2" />}
      </Dialog>
    </Section>
  );
}
