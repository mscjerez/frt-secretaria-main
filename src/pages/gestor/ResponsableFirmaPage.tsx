/**
 * Página del enlace que recibe el responsable de la actividad cuando el jefe/a de grupo no asiste al
 * campamento completo: verifica su correo personal con un código, revisa las dos declaraciones
 * (rellenas a su nombre) y las firma. Con su firma empieza la revisión de secretaría y animación pedagógica.
 */
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { CircleCheck, Download, Link2Off, Mail, PenLine } from 'lucide-react';
import { api, ApiError, base64ToBytes, type CampamentoFila } from '../../lib/api';
import { downloadBytes } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { CheckCard, Section } from '../../components/form';
import { fechasCampamento, tipoEnFrase } from '../../components/campamento';
import { PdfViewer } from '../../components/PdfViewer';
import { SignaturePad, type SignaturePadHandle } from '../../components/SignaturePad';
import { Button, Card, ErrorNote, Input, Spinner } from '../../components/ui';
import { toast } from '../../components/Toast';
import { Shell } from '../family/layout';

interface Info {
  campamento: CampamentoFila;
  responsable: { nombre: string; dni: string };
  correo: string;
  lugarFirma: string;
}
interface Documento {
  filename: string;
  pdf: Uint8Array;
}
const TITULO = 'Declaraciones del campamento';

export default function ResponsableFirmaPage() {
  const { token = '' } = useParams();
  const { data, error } = useApi<Info>(`/api/firma-campamento/${token}`);
  const [emailToken, setEmailToken] = useState<string | null>(null);
  const [firmados, setFirmados] = useState<Documento[] | null>(null);

  if (error) {
    const code = error instanceof ApiError ? error.code : '';
    return (
      <Shell title={TITULO}>
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <Link2Off aria-hidden className="size-12 text-fg-3" />
          <h1 className="text-heading font-semibold">{code === 'link_used' ? 'Ya no hay nada pendiente de firma' : code === 'link_expired' ? 'El enlace ha caducado' : 'Enlace no válido'}</h1>
          <p className="max-w-md text-ui text-fg-2">{error instanceof Error ? error.message : String(error)}</p>
        </Card>
      </Shell>
    );
  }
  if (!data) return <Spinner />;
  const c = data.campamento;

  if (firmados) {
    return (
      <Shell title={TITULO} groupName={c.groupName}>
        <Card className="flex flex-col items-center gap-4 p-6 text-center sm:p-10">
          <CircleCheck aria-hidden className="size-14 text-yes" />
          <h1 className="text-heading font-bold">Declaraciones firmadas</h1>
          <p className="max-w-md text-body text-fg-2">
            Están guardadas con el resto de la solicitud. Ahora la revisan secretaría y animación pedagógica; con los dos OK, el delegado/a firmará el permiso. Hemos avisado al grupo.
          </p>
          <div className="flex w-full max-w-md flex-col gap-2">
            {firmados.map((d) => (
              <Button key={d.filename} className="h-auto whitespace-normal py-2.5 text-start" icon={<Download aria-hidden className="size-4 shrink-0" />} onClick={() => downloadBytes(d.pdf, d.filename)}>
                {d.filename.replace(/\.pdf$/, '')}
              </Button>
            ))}
          </div>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell title={TITULO} groupName={c.groupName}>
      <Card className="flex flex-col gap-1 p-4 sm:p-6">
        <h1 className="text-heading font-bold">{c.nombre}</h1>
        <p className="text-ui text-fg-2">
          {c.groupName} · campamento de {tipoEnFrase(c)} · {fechasCampamento(c.desde, c.hasta)}
        </p>
        <p className="text-ui text-fg-2">
          {c.lugar} ({c.provincia})
        </p>
        <p className="mt-2 text-ui text-fg-2">
          El jefe/a de grupo no asiste al campamento completo, así que tú, <strong>{data.responsable.nombre}</strong>, como responsable de la actividad, firmas también la declaración
          responsable de tenencia de la documentación y la declaración responsable para la autorización del campamento.
        </p>
      </Card>
      <Codigo token={token} correo={data.correo} verificado={Boolean(emailToken)} onVerificado={setEmailToken} />
      {emailToken && <Firmar token={token} info={data} emailToken={emailToken} onCaducado={() => setEmailToken(null)} onDone={(d) => (setFirmados(d), window.scrollTo({ top: 0 }))} />}
    </Shell>
  );
}

/** Código de un solo uso al correo personal del responsable: acredita que la firma es suya. */
function Codigo({ token, correo, verificado, onVerificado }: { token: string; correo: string; verificado: boolean; onVerificado: (t: string) => void }) {
  const [enviado, setEnviado] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'send' | 'verify' | null>(null);
  const [fallo, setFallo] = useState<unknown>(null);
  const [espera, setEspera] = useState(0);

  useEffect(() => {
    if (!espera) return;
    const t = setTimeout(() => setEspera((x) => x - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const enviar = async () => {
    setBusy('send');
    setFallo(null);
    try {
      await api.post(`/api/firma-campamento/${token}/codigo`, {});
      setEnviado(true);
      setCode('');
      setEspera(45);
      toast(`Código enviado a ${correo}`);
    } catch (e) {
      setFallo(e);
    } finally {
      setBusy(null);
    }
  };

  const verificar = async () => {
    setBusy('verify');
    setFallo(null);
    try {
      const r = await api.post<{ emailToken: string }>(`/api/firma-campamento/${token}/codigo/verificar`, { code });
      onVerificado(r.emailToken);
    } catch (e) {
      setFallo(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      title="1. Verifica tu correo"
      description="Te enviamos un código de 6 cifras al correo donde recibiste este enlace. Acredita que la firma es tuya y queda en el registro de la firma."
      aside={verificado ? <CircleCheck aria-label="Verificado" className="size-6 text-yes" /> : <Mail aria-hidden className="size-6 text-fg-3" />}
    >
      {verificado ? (
        <p className="rounded-xl bg-yes-soft px-3.5 py-2.5 text-ui text-yes-fg">
          Correo verificado: <strong>{correo}</strong>
        </p>
      ) : !enviado ? (
        <Button className="self-start" variant="primary" loading={busy === 'send'} icon={<Mail aria-hidden className="size-4" />} onClick={enviar}>
          Enviar el código a {correo}
        </Button>
      ) : (
        <>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              void verificar();
            }}
          >
            <div className="sm:w-48">
              <Input
                label="Código recibido"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="tabular text-center text-heading tracking-[0.3em]"
                data-autofocus
              />
            </div>
            <Button type="submit" variant="primary" loading={busy === 'verify'} disabled={code.length !== 6}>
              Verificar
            </Button>
            <Button variant="ghost" disabled={espera > 0 || busy !== null} onClick={enviar}>
              {espera > 0 ? `Reenviar en ${espera} s` : 'Reenviar código'}
            </Button>
          </form>
          <p className="text-caption text-fg-3">Revisa también la carpeta de spam o promociones. El código caduca en 10 minutos.</p>
        </>
      )}
      <ErrorNote error={fallo} />
    </Section>
  );
}

function Firmar({
  token,
  info,
  emailToken,
  onCaducado,
  onDone,
}: {
  token: string;
  info: Info;
  emailToken: string;
  onCaducado: () => void;
  onDone: (d: Documento[]) => void;
}) {
  const [preview, setPreview] = useState<Uint8Array | null>(null);
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [acepto, setAcepto] = useState(false);
  const [vacia, setVacia] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const pad = useRef<SignaturePadHandle>(null);

  useEffect(() => {
    let cancelado = false;
    api
      .post<{ pdf: string }>(`/api/firma-campamento/${token}/vista-previa`, {})
      .then((r) => !cancelado && setPreview(base64ToBytes(r.pdf)))
      .catch((e) => !cancelado && setPreviewError(e));
    return () => {
      cancelado = true;
    };
  }, [token]);

  const firmar = async () => {
    const e: Record<string, string> = {};
    if (!acepto) e.acepto = 'Tienes que aceptar las declaraciones para firmarlas.';
    if (vacia) e.firma = 'Firma en el recuadro.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const signature = pad.current?.toPng();
    if (!signature) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ documentos: { filename: string; pdf: string }[] }>(`/api/firma-campamento/${token}/firmar`, { signature, emailToken, acepto: true });
      onDone(r.documentos.map((d) => ({ filename: d.filename, pdf: base64ToBytes(d.pdf) })));
    } catch (er) {
      if (er instanceof ApiError && er.code === 'email_unverified') {
        toast(er.message, 'error');
        return onCaducado();
      }
      if (er instanceof ApiError && er.data?.errors) setErrors(er.data.errors as Record<string, string>);
      setError(er);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Section title="2. Revisa las declaraciones" description="Rellenas con los datos de la solicitud, a tu nombre como responsable de la actividad. Todavía sin firmar.">
        {!preview && !previewError && <Spinner label="Preparando las declaraciones…" />}
        <ErrorNote error={previewError} />
        {preview && (
          <div className="-mx-4 rounded-none bg-surface-2 sm:mx-0 sm:rounded-2xl">
            <PdfViewer data={preview} />
          </div>
        )}
      </Section>
      <Section title="3. Firma" description={`Firmas en ${info.lugarFirma || 'el lugar indicado por el grupo'} como ${info.responsable.nombre} (DNI ${info.responsable.dni}).`}>
        <CheckCard id="r-acepto" checked={acepto} onChange={setAcepto} error={errors.acepto} required>
          Como responsable de la actividad, declaro que los datos son ciertos y firmo la declaración responsable de tenencia de la documentación y la declaración
          responsable para la autorización del campamento, tal como aparecen en la vista previa.
        </CheckCard>
        <SignaturePad ref={pad} onChange={setVacia} disabled={busy} error={errors.firma} />
        <ErrorNote error={error} />
        <Button className="sm:self-end" variant="primary" size="lg" icon={<PenLine aria-hidden className="size-5" />} loading={busy} disabled={!preview} onClick={firmar}>
          Firmar las declaraciones
        </Button>
      </Section>
    </>
  );
}
