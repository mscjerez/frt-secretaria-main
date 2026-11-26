import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { CircleCheck } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Card, ErrorNote, Input, Spinner } from '../components/ui';

export default function PasswordPage() {
  const { token = '' } = useParams();
  const [info, setInfo] = useState<{ email: string; name: string; firstTime: boolean } | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api.get<typeof info>(`/api/auth/password/${token}`).then(setInfo).catch(setLoadError);
  }, [token]);

  const submit = async () => {
    if (password !== repeat) return setError(new Error('Las contraseñas no coinciden.'));
    setBusy(true);
    setError(null);
    try {
      await api.post(`/api/auth/password/${token}`, { password });
      setDone(true);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 sm:p-8">
        {loadError ? (
          <div className="flex flex-col gap-4">
            <ErrorNote error={loadError} />
            <Link to="/entrar" className="text-ui text-accent-fg underline">
              Ir a la pantalla de acceso
            </Link>
          </div>
        ) : !info ? (
          <Spinner />
        ) : done ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <CircleCheck aria-hidden className="size-12 text-yes" />
            <h1 className="text-heading font-semibold">Contraseña guardada</h1>
            <p className="text-ui text-fg-2">Ya puedes entrar con tu correo y la nueva contraseña.</p>
            <Link to="/entrar" className="press mt-2 inline-flex h-11 items-center rounded-xl bg-accent px-4 text-ui font-medium text-on-accent">
              Entrar
            </Link>
          </div>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <h1 className="text-heading font-semibold">{info.firstTime ? 'Elige tu contraseña' : 'Cambia tu contraseña'}</h1>
            <p className="text-ui text-fg-2">Cuenta: {info.email}</p>
            <input type="email" autoComplete="username" value={info.email} readOnly hidden />
            <Input label="Nueva contraseña" type="password" autoComplete="new-password" hint="Al menos 10 caracteres. Mejor una frase." value={password} onChange={(e) => setPassword(e.target.value)} required />
            <Input label="Repítela" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} required />
            <ErrorNote error={error} />
            <Button type="submit" variant="primary" size="lg" block loading={busy}>
              Guardar contraseña
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
