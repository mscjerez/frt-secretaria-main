import { useEffect, useRef, useState } from 'react';
import { CircleCheck, Mail, PenLine } from 'lucide-react';
import { api, ApiError, type PublicInfo } from '../../lib/api';
import { Section } from '../../components/form';
import { SignaturePad, type SignaturePadHandle } from '../../components/SignaturePad';
import { Button, ErrorNote, Input } from '../../components/ui';
import { toast } from '../../components/Toast';

export interface EmailVerification {
  email: string;
  token: string;
  verifiedAt: string;
}

/** Quién firma, tal como se muestra antes de firmar. */
export interface Signer {
  nombre: string;
  apellidos: string;
  dni: string;
  email: string;
  /** «madre o tutora de Lucía…», «Responsable · Lobatos»… */
  calidad: string;
  /** Paso del formulario donde se puede corregir el correo. */
  pasoCorreo: string;
}

export function SignStep({
  token,
  signer,
  info,
  verification,
  setVerification,
  onSign,
  signing,
  signError,
}: {
  token: string;
  signer: Signer;
  info: PublicInfo;
  verification: EmailVerification | null;
  setVerification: (v: EmailVerification | null) => void;
  onSign: (signaturePng: string) => void;
  signing: boolean;
  signError: unknown;
}) {
  const email = signer.email.trim().toLowerCase();
  const verified = verification?.email === email;
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'send' | 'verify' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [sigEmpty, setSigEmpty] = useState(true);
  const [sigError, setSigError] = useState<string | null>(null);
  const padRef = useRef<SignaturePadHandle>(null);

  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async () => {
    setBusy('send');
    setError(null);
    try {
      await api.post(`/api/public/${token}/email/send`, { email });
      setSent(true);
      setCooldown(45);
      toast(`Te hemos enviado un código a ${email}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const verify = async () => {
    setBusy('verify');
    setError(null);
    try {
      const r = await api.post<{ emailToken: string; verifiedAt: string }>(`/api/public/${token}/email/verify`, { email, code });
      setVerification({ email, token: r.emailToken, verifiedAt: r.verifiedAt });
      setCode('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const sign = () => {
    const png = padRef.current?.toPng();
    if (!png) {
      setSigError('Firma en el recuadro antes de continuar.');
      return;
    }
    setSigError(null);
    onSign(png);
  };

  return (
    <div className="flex flex-col gap-4">
      <Section title="Quién firma">
        <div className="rounded-xl bg-surface-2 p-3.5 text-ui">
          <p className="font-semibold">
            {signer.nombre} {signer.apellidos}
          </p>
          <p className="text-fg-2">
            DNI/NIE {signer.dni} · {signer.calidad}
          </p>
          <p className="text-fg-2">Inscripción en {info.group.name}</p>
        </div>
      </Section>

      <Section
        title="1. Verifica tu correo"
        description="Te enviamos un código de 6 cifras. Así acreditamos que la firma es tuya y te mandamos aquí la copia del documento."
        aside={verified ? <CircleCheck aria-label="Verificado" className="size-6 text-yes" /> : <Mail aria-hidden className="size-6 text-fg-3" />}
      >
        {verified ? (
          <p className="rounded-xl bg-yes-soft px-3.5 py-2.5 text-ui text-yes-fg">
            Correo verificado: <strong>{email}</strong>
          </p>
        ) : (
          <>
            <p className="text-ui">
              Correo: <strong>{email}</strong>
              <span className="text-fg-3"> (si no es correcto, cámbialo en el paso «{signer.pasoCorreo}»)</span>
            </p>
            {!sent ? (
              <Button variant="primary" loading={busy === 'send'} onClick={send} icon={<Mail aria-hidden className="size-4" />} className="self-start">
                Enviarme el código
              </Button>
            ) : (
              <form
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  void verify();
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
                <Button variant="ghost" disabled={cooldown > 0 || busy !== null} onClick={send}>
                  {cooldown > 0 ? `Reenviar en ${cooldown} s` : 'Reenviar código'}
                </Button>
              </form>
            )}
            {sent && <p className="text-caption text-fg-3">Revisa también la carpeta de spam o promociones. El código caduca en 10 minutos.</p>}
            {error && <ErrorNote error={error} />}
          </>
        )}
      </Section>

      <Section title="2. Firma" description="Firma como lo harías en papel. Después podrás revisar el documento completo antes de enviarlo." aside={<PenLine aria-hidden className="size-6 text-fg-3" />}>
        <SignaturePad ref={padRef} onChange={(e) => (setSigEmpty(e), e || setSigError(null))} error={sigError} />
        <p className="text-caption leading-relaxed text-fg-3">
          Al pulsar «Firmar y revisar», tu firma manuscrita se estampa en todas las páginas del documento junto con la fecha, la hora y el correo verificado. Es una firma
          electrónica con plena validez legal (Reglamento UE 910/2014 eIDAS y Ley 6/2020). No guardamos los datos del trazo, solo la imagen de la firma.
        </p>
        <ErrorNote error={signError} />
        <Button
          variant="primary"
          size="lg"
          block
          loading={signing}
          disabled={!verified || sigEmpty}
          onClick={sign}
          icon={<PenLine aria-hidden className="size-5" />}
        >
          Firmar y revisar el documento
        </Button>
        {!verified && <p className="text-center text-caption text-fg-3">Primero verifica tu correo.</p>}
      </Section>
    </div>
  );
}
