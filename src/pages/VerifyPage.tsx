import { useRef, useState } from 'react';
import { CircleCheck, CircleX, FileSearch, Upload } from 'lucide-react';
import { TIPOS_CAMPAMENTO, type TipoCampamento } from '../../shared/validation.ts';
import { api } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { Button, Card, ErrorNote } from '../components/ui';

interface Result {
  found: boolean;
  /** «djp»: la declaración responsable de una persona adulta (PDF aparte de la inscripción). */
  kind?: 'final' | 'djp' | 'campamento';
  /** Campamento: nombre del documento, del campamento y su tipo. */
  documento?: string;
  campamento?: string;
  tipoCampamento?: string;
  docId?: string;
  groupName?: string;
  rama?: string;
  ronda?: string;
  signedAt?: string;
  submittedAt?: string;
}

/** Comprueba si un PDF es exactamente el que se firmó. El archivo no sale del navegador: solo su huella. */
export default function VerifyPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [hash, setHash] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const check = async (file: File) => {
    setBusy(true);
    setError(null);
    setResult(null);
    setName(file.name);
    try {
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
      setHash(hex);
      setResult(await api.post<Result>('/api/public/verify', { hash: hex }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <Card className="flex w-full max-w-lg flex-col gap-4 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <FileSearch aria-hidden className="size-8 text-accent-fg" />
          <h1 className="text-heading font-semibold">Verificar un documento firmado</h1>
        </div>
        <p className="text-ui text-fg-2">
          Elige el PDF de una inscripción o de una solicitud de campamento para comprobar que es el original firmado y que no se ha modificado. El archivo no se sube: tu navegador calcula su huella
          SHA-256 y solo se envía esa huella.
        </p>
        <input ref={inputRef} type="file" accept="application/pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && check(e.target.files[0])} />
        <Button variant="primary" size="lg" loading={busy} icon={<Upload aria-hidden className="size-5" />} onClick={() => inputRef.current?.click()}>
          Elegir PDF
        </Button>
        <ErrorNote error={error} />
        {result && (
          <div className={result.found ? 'rounded-xl bg-yes-soft p-4 text-yes-fg' : 'rounded-xl bg-no-soft p-4 text-no-fg'}>
            <p className="flex items-center gap-2 text-title font-semibold">
              {result.found ? <CircleCheck aria-hidden className="size-5" /> : <CircleX aria-hidden className="size-5" />}
              {result.found
                ? result.kind === 'djp'
                  ? 'Documento original: declaración responsable (DJP)'
                  : result.kind === 'campamento'
                    ? `Documento original: ${result.documento}`
                    : 'Documento original'
                : 'No coincide con ningún documento firmado'}
            </p>
            {result.found && result.kind === 'campamento' ? (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-ui">
                <dt>Grupo</dt>
                <dd>{result.groupName}</dd>
                <dt>Campamento</dt>
                <dd>
                  {result.campamento} ({TIPOS_CAMPAMENTO[result.tipoCampamento as TipoCampamento] ?? result.tipoCampamento})
                </dd>
                <dt>Guardado</dt>
                <dd>{fmtDateTime(result.submittedAt)}</dd>
                <dt>ID</dt>
                <dd className="font-mono text-caption break-all">{result.docId}</dd>
              </dl>
            ) : result.found ? (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-ui">
                <dt>Grupo</dt>
                <dd>{result.groupName}</dd>
                <dt>Rama · ronda</dt>
                <dd>
                  {result.rama} · {result.ronda}
                </dd>
                <dt>Firmado</dt>
                <dd>{fmtDateTime(result.signedAt)}</dd>
                <dt>Enviado</dt>
                <dd>{fmtDateTime(result.submittedAt)}</dd>
                <dt>ID</dt>
                <dd className="font-mono text-caption break-all">{result.docId}</dd>
              </dl>
            ) : (
              <p className="mt-1 text-ui">Puede que el archivo se haya modificado, que sea otra versión o que no se haya generado en esta plataforma.</p>
            )}
          </div>
        )}
        {hash && (
          <p className="text-caption break-all text-fg-3">
            {name}: <span className="font-mono">{hash}</span>
          </p>
        )}
      </Card>
    </div>
  );
}
