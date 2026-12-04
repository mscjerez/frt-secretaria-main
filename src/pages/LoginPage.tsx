import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { KeyRound, LogIn, Mail, ShieldCheck, Smartphone } from 'lucide-react';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Button, Card, ErrorNote, Input } from '../components/ui';
import { toast } from '../components/Toast';

type Login =
  | { method: 'totp'; challenge: string }
  // Solo en desarrollo (DEV_SKIP_2FA en la API): la sesión ya está abierta.
  | { method: 'none'; challenge?: undefined }
  | { method: 'email'; challenge: string; sentTo: string }
  | { method: 'totp_setup'; challenge: string; setup: { qr: string; secret: string } };

export const homeFor = (role?: string) => (role === 'admin' ? '/admin' : role === 'gestor' || role === 'animacion' ? '/gestor' : '/grupo');

export default function LoginPage() {
  const { user, refresh } = useSession();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<Login | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [forgot, setForgot] = useState(false);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const login = () =>
    run(async () => {
      const r = await api.post<Login>('/api/auth/login', { email, password });
      if (r.method === 'none') {
        const me = await refresh();
        navigate(homeFor(me?.role), { replace: true });
        return;
      }
      setStep(r);
      setCode('');
    });

  const verify = () =>
    run(async () => {
      await api.post('/api/auth/verify', { challenge: step!.challenge, code });
      const me = await refresh();
      navigate(homeFor(me?.role), { replace: true });
    });

  const resend = () =>
    run(async () => {
      await api.post('/api/auth/resend', { challenge: step!.challenge });
      toast('Te hemos enviado un código nuevo.');
    });

  const sendForgot = () =>
    run(async () => {
      await api.post('/api/auth/password/forgot', { email });
      toast('Si el correo está dado de alta, te llegará un enlace para cambiar la contraseña.');
      setForgot(false);
    });

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <img src="/logo.svg" alt="Scouts Católicos Asidonia-Jerez" width={56} height={56} className="size-14" />
          <div>
            <h1 className="text-heading font-semibold">Secretaría</h1>
            <p className="text-caption text-fg-3">Movimiento Scout Católico · Jerez</p>
          </div>
        </div>

        {!step && !forgot && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void login();
            }}
          >
            <Input label="Correo" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Contraseña" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <ErrorNote error={error} />
            <Button type="submit" variant="primary" size="lg" block loading={busy} icon={<LogIn aria-hidden className="size-5" />}>
              Continuar
            </Button>
            <Button variant="ghost" onClick={() => (setForgot(true), setError(null))}>
              He olvidado mi contraseña
            </Button>
          </form>
        )}

        {forgot && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void sendForgot();
            }}
          >
            <p className="text-ui text-fg-2">Escribe tu correo y te enviaremos un enlace para elegir una contraseña nueva.</p>
            <Input label="Correo" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <ErrorNote error={error} />
            <Button type="submit" variant="primary" block loading={busy} icon={<KeyRound aria-hidden className="size-4" />}>
              Enviar enlace
            </Button>
            <Button variant="ghost" onClick={() => setForgot(false)}>
              Volver
            </Button>
          </form>
        )}

        {step && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void verify();
            }}
          >
            {step.method === 'totp_setup' && (
              <div className="flex flex-col gap-3">
                <p className="flex items-center gap-2 text-title font-semibold">
                  <ShieldCheck aria-hidden className="size-5 text-accent-fg" />
                  Activa la verificación en dos pasos
                </p>
                <ol className="list-decimal ps-5 text-ui text-fg-2">
                  <li>Abre Google Authenticator (o una app compatible).</li>
                  <li>Pulsa «+» y escanea este código QR.</li>
                  <li>Escribe el código de 6 cifras que aparece.</li>
                </ol>
                <img src={step.setup.qr} alt="Código QR para Google Authenticator" className="mx-auto size-56 rounded-xl bg-white p-2" />
                <details className="text-caption text-fg-3">
                  <summary className="cursor-pointer">¿No puedes escanearlo? Introduce la clave a mano</summary>
                  <p className="mt-1 font-mono text-ui break-all text-fg">{step.setup.secret}</p>
                </details>
              </div>
            )}
            {step.method === 'totp' && (
              <p className="flex items-start gap-2 text-ui text-fg-2">
                <Smartphone aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-fg" />
                Escribe el código de 6 cifras de Google Authenticator.
              </p>
            )}
            {step.method === 'email' && (
              <p className="flex items-start gap-2 text-ui text-fg-2">
                <Mail aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-fg" />
                Te hemos enviado un código de 6 cifras a {step.sentTo}. Caduca en 10 minutos.
              </p>
            )}
            <Input
              label="Código"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="tabular text-center text-heading tracking-[0.3em]"
              autoFocus
            />
            <ErrorNote error={error} />
            <Button type="submit" variant="primary" size="lg" block loading={busy} disabled={code.length !== 6}>
              Entrar
            </Button>
            <div className="flex justify-between gap-2">
              <Button variant="ghost" onClick={() => (setStep(null), setError(null))}>
                Volver
              </Button>
              {step.method === 'email' && (
                <Button variant="ghost" onClick={resend} disabled={busy}>
                  Reenviar código
                </Button>
              )}
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
