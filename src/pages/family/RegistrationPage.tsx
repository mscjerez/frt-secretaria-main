import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, CircleCheck, ClipboardList, Download, HeartPulse, Link2Off, PenLine, ShieldCheck, UserRound, Users } from 'lucide-react';
import {
  DIAS_ENLACE_FIRMA,
  inscripcionVacia,
  normalizarInscripcion,
  validarAutorizaciones,
  validarMenor,
  validarSalud,
  validarTutores,
  type Errores,
  type Inscripcion,
} from '../../../shared/validation.ts';
import { api, ApiError, apiUrl, base64ToBytes, type PublicInfo } from '../../lib/api';
import { downloadBytes } from '../../lib/format';
import { PdfViewer } from '../../components/PdfViewer';
import { loadPdfjs } from '../../lib/pdfjs';
import { Button, Card, ErrorNote, Spinner } from '../../components/ui';
import { Progress, Shell } from './layout';
import { toast } from '../../components/Toast';
import { StepAutorizaciones, StepFamilia, StepMenor, StepSalud } from './steps';
import { SignStep, type EmailVerification } from './SignStep';

type StepId = 'inicio' | 'menor' | 'familia' | 'salud' | 'autorizaciones' | 'firma' | 'revision' | 'enviado';
const STEPS: { id: StepId; label: string; icon: typeof UserRound }[] = [
  { id: 'menor', label: 'Menor', icon: UserRound },
  { id: 'familia', label: 'Familia', icon: Users },
  { id: 'salud', label: 'Salud', icon: HeartPulse },
  { id: 'autorizaciones', label: 'Autorizaciones', icon: ClipboardList },
  { id: 'firma', label: 'Firma', icon: PenLine },
  { id: 'revision', label: 'Revisión', icon: ShieldCheck },
];
const ORDER: StepId[] = ['inicio', ...STEPS.map((s) => s.id), 'enviado'];

/** Qué campos valida cada paso (el prefijo de la clave del error). */
const STEP_OF_ERROR = (key: string): StepId =>
  key.startsWith('menor.') ? 'menor' : key.startsWith('tutores') || key === 'firmante' || key === 'custodiaCompartida' ? 'familia' : key.startsWith('salud.') ? 'salud' : 'autorizaciones';

interface Preview {
  reviewToken: string;
  docId: string;
  pdf: Uint8Array;
  signature: string;
}
interface Done {
  docId: string;
  finalHash: string;
  filename: string;
  mail: { family: string; group: string };
  /** Quién más tiene que firmar (menor de 14+ y/o el otro tutor): les llega un enlace por correo. */
  firmasPendientes?: string[];
  pdf: Uint8Array;
}

/*
 * Borrador en sessionStorage: sobrevive a una recarga accidental pero se borra al cerrar
 * la pestaña (en un dispositivo compartido no quedan datos de salud guardados).
 */
const draftKey = (token: string) => `inscripcion:${token}`;
function loadDraft(token: string): { data: Inscripcion; step: StepId } | null {
  try {
    const raw = sessionStorage.getItem(draftKey(token));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const step: StepId = ORDER.includes(parsed.step) && !['firma', 'revision', 'enviado'].includes(parsed.step) ? parsed.step : 'menor';
    return { data: normalizarInscripcion(parsed.data), step };
  } catch {
    return null;
  }
}

const AdultRegistration = lazy(() => import('./AdultRegistration'));

/** Página del enlace público: según el tipo del enlace, inscripción de menores o de personas adultas. */
export default function RegistrationPage() {
  const { token = '' } = useParams();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);

  useEffect(() => {
    api
      .get<PublicInfo>(`/api/public/${token}`)
      .then(setInfo)
      .catch((e) => setLoadError(e instanceof ApiError ? e : new ApiError(0, String(e), 'error')));
  }, [token]);

  if (loadError) {
    return (
      <Shell>
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <Link2Off aria-hidden className="size-10 text-fg-3" />
          <h1 className="text-heading font-semibold">No podemos abrir la inscripción</h1>
          <p className="max-w-sm text-ui text-fg-2">{loadError.message}</p>
        </Card>
      </Shell>
    );
  }
  const loading = (
    <Shell>
      <Spinner label="Cargando el formulario…" />
    </Shell>
  );
  if (!info) return loading;
  if (info.kind && info.kind !== 'menores') {
    return (
      <Suspense fallback={loading}>
        <AdultRegistration token={token} info={info} />
      </Suspense>
    );
  }
  return <MinorsRegistration token={token} info={info} />;
}

function MinorsRegistration({ token, info }: { token: string; info: PublicInfo }) {
  const draft = useMemo(() => loadDraft(token), [token]);
  const [data, setData] = useState<Inscripcion>(() => draft?.data ?? inscripcionVacia());
  const [step, setStep] = useState<StepId>(draft ? draft.step : 'inicio');
  const [errors, setErrors] = useState<Errores>({});
  const [files, setFiles] = useState<File[]>([]);
  const [verification, setVerification] = useState<EmailVerification | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const topRef = useRef<HTMLDivElement>(null);

  // El visor de PDF se descarga ya, con la web que está abierta (ver lib/pdfjs.ts).
  useEffect(() => {
    const t = setTimeout(() => loadPdfjs().catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (step === 'enviado') return;
    try {
      sessionStorage.setItem(draftKey(token), JSON.stringify({ data, step }));
    } catch {
      /* modo privado o sin espacio: no pasa nada */
    }
  }, [data, step, token]);

  // Aviso al cerrar la pestaña con datos a medias.
  useEffect(() => {
    if (step === 'inicio' || step === 'enviado') return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [step]);

  const update = useCallback((fn: (d: Inscripcion) => void) => {
    setData((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setPreview(null); // cualquier cambio invalida el documento firmado
  }, []);

  // Al corregir un campo, su error desaparece (los demás se mantienen hasta corregirlos).
  const prevData = useRef(data);
  useEffect(() => {
    if (prevData.current === data) return;
    prevData.current = data;
    setErrors((prev) => {
      const keys = Object.keys(prev);
      if (!keys.length) return prev;
      const fresh = validateStep(step);
      const kept: Errores = {};
      for (const k of keys) if (fresh[k]) kept[k] = fresh[k];
      return kept;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const go = (s: StepId) => {
    setStep(s);
    setActionError(null);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const validateStep = (s: StepId): Errores => {
    if (s === 'menor') return validarMenor(data.menor, info.parametros);
    if (s === 'familia') return validarTutores(data);
    if (s === 'salud') return validarSalud(data.salud);
    if (s === 'autorizaciones') return validarAutorizaciones(data.autorizaciones);
    return {};
  };

  const showErrors = (e: Errores) => {
    setErrors(e);
    const first = Object.keys(e)[0];
    requestAnimationFrame(() => {
      const el = document.getElementById(`f-${first}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.focus({ preventScroll: true });
    });
    toast('Revisa los campos marcados.', 'error');
  };

  const next = () => {
    const e = validateStep(step);
    if (Object.keys(e).length) return showErrors(e);
    setErrors({});
    go(ORDER[ORDER.indexOf(step) + 1]);
  };
  const back = () => go(ORDER[Math.max(1, ORDER.indexOf(step) - 1)]);

  const sign = async (signature: string) => {
    if (!verification) return;
    setBusy(true);
    setActionError(null);
    try {
      const r = await api.post<{ reviewToken: string; docId: string; pdf: string }>(`/api/public/${token}/preview`, {
        data,
        signature,
        emailToken: verification.token,
      });
      setPreview({ reviewToken: r.reviewToken, docId: r.docId, pdf: base64ToBytes(r.pdf), signature });
      go('revision');
    } catch (e) {
      handleServerError(e);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!preview || !verification) return;
    setBusy(true);
    setActionError(null);
    try {
      const form = new FormData();
      form.append('payload', JSON.stringify({ data, signature: preview.signature, emailToken: verification.token, reviewToken: preview.reviewToken }));
      files.forEach((f) => form.append('anexo', f, f.name));
      const r = await api.post<Omit<Done, 'pdf'> & { pdf: string }>(`/api/public/${token}/submit`, form);
      setDone({ ...r, pdf: base64ToBytes(r.pdf) });
      try {
        sessionStorage.removeItem(draftKey(token));
      } catch {
        /* nada */
      }
      go('enviado');
    } catch (e) {
      handleServerError(e);
    } finally {
      setBusy(false);
    }
  };

  function handleServerError(e: unknown) {
    if (e instanceof ApiError && e.code === 'validation' && e.data?.errors) {
      const errs = e.data.errors as Errores;
      setPreview(null);
      go(STEP_OF_ERROR(Object.keys(errs)[0]));
      setTimeout(() => showErrors(errs), 50);
      return;
    }
    if (e instanceof ApiError && e.code === 'email_unverified') {
      setVerification(null);
      setPreview(null);
      go('firma');
    } else if (e instanceof ApiError && (e.code === 'review_expired' || e.code === 'review_mismatch')) {
      setPreview(null);
      go('firma');
    }
    setActionError(e);
  }

  const anotherSibling = () => {
    // Mantiene los datos de la familia para inscribir a otro hermano o hermana.
    setData((d) => ({ ...inscripcionVacia(), tutores: d.tutores, firmante: d.firmante, menor: { ...inscripcionVacia().menor, apellidos: d.menor.apellidos, direccion: d.menor.direccion, cp: d.menor.cp, localidad: d.menor.localidad, provincia: d.menor.provincia, telefonoFijo: d.menor.telefonoFijo } }));
    setFiles([]);
    setPreview(null);
    setDone(null);
    go('menor');
  };

  /* ---------------------------------------------------------------- Vista */

  const stepIdx = STEPS.findIndex((s) => s.id === step);
  const props = { data, update, errors, info };

  return (
    <Shell groupName={info.group.name}>
      <div ref={topRef} className="scroll-mt-4" />
      {stepIdx >= 0 && <Progress steps={STEPS} current={stepIdx} />}

      {step === 'inicio' && <Welcome info={info} templateUrl={apiUrl(`/api/public/${token}/plantilla`)} hasDraft={Boolean(draft)} onStart={() => go('menor')} />}
      {step === 'menor' && <StepMenor {...props} />}
      {step === 'familia' && <StepFamilia {...props} />}
      {step === 'salud' && <StepSalud {...props} files={files} setFiles={setFiles} />}
      {step === 'autorizaciones' && <StepAutorizaciones {...props} />}
      {step === 'firma' && (
        <SignStep
          token={token}
          signer={{
            ...data.tutores[data.firmante],
            calidad: `${['padre o tutor', 'madre o tutora'][data.firmante]} de ${data.menor.nombre} ${data.menor.apellidos}`,
            pasoCorreo: 'Familia',
          }}
          info={info}
          verification={verification}
          setVerification={setVerification}
          onSign={sign}
          signing={busy}
          signError={actionError}
        />
      )}
      {step === 'revision' && preview && (
        <div className="flex flex-col gap-4">
          <Card className="p-4 sm:p-6">
            <h2 className="text-title font-semibold">Revisa el documento firmado</h2>
            <p className="mt-1 text-ui text-fg-2">
              Comprueba que todo está bien. Si hay algo que corregir, vuelve atrás: tendrás que firmar de nuevo. Al confirmar, el documento se guarda en la unidad del
              grupo y te llega una copia por correo.
            </p>
            {files.length > 0 && <p className="mt-2 text-caption text-fg-3">Se adjuntarán {files.length} documento(s) junto a la inscripción.</p>}
          </Card>
          <div className="-mx-4 rounded-none bg-surface-2 sm:mx-0 sm:rounded-2xl">
            <PdfViewer data={preview.pdf} />
          </div>
          <ErrorNote error={actionError} />
        </div>
      )}
      {step === 'enviado' && done && (
        <Card className="flex flex-col items-center gap-4 p-6 text-center sm:p-10">
          <CircleCheck aria-hidden className="size-14 text-yes" />
          <h1 className="text-display font-bold tracking-[-0.02em]">¡Inscripción enviada!</h1>
          <p className="max-w-md text-body text-fg-2">
            Hemos guardado el documento firmado en {info.group.name}.{' '}
            {done.mail.family === 'enviado' ? 'Te hemos enviado una copia por correo.' : 'No hemos podido enviarte la copia por correo: descárgala ahora.'}
          </p>
          {done.firmasPendientes && done.firmasPendientes.length > 0 && (
            <p className="max-w-md rounded-xl bg-accent-soft px-3.5 py-2.5 text-ui text-fg">
              Falta la firma de <strong>{done.firmasPendientes.join(' y ')}</strong>. Le{done.firmasPendientes.length > 1 ? 's' : ''} hemos enviado un enlace
              personal por correo, válido {DIAS_ENLACE_FIRMA} días. Si no le{done.firmasPendientes.length > 1 ? 's' : ''} llega, pide al grupo que lo reenvíe.
            </p>
          )}
          <Button variant="primary" size="lg" icon={<Download aria-hidden className="size-5" />} onClick={() => downloadBytes(done.pdf, done.filename)}>
            Descargar copia
          </Button>
          <div className="w-full max-w-md rounded-xl bg-surface-2 p-3 text-start text-caption text-fg-2">
            <p>
              <strong>Identificador:</strong> {done.docId}
            </p>
            <p className="break-all">
              <strong>Huella SHA-256:</strong> <span className="font-mono">{done.finalHash}</span>
            </p>
          </div>
          <Button variant="ghost" onClick={anotherSibling}>
            Inscribir a otro hermano o hermana
          </Button>
        </Card>
      )}

      {/* Barra de navegación fija abajo (cómoda con el pulgar). */}
      {step !== 'inicio' && step !== 'enviado' && (
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
          <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
            <Button variant="secondary" size="lg" onClick={back} disabled={busy || step === 'menor'} icon={<ArrowLeft aria-hidden className="size-5" />}>
              <span className="max-sm:sr-only">Atrás</span>
            </Button>
            <div className="flex-1" />
            {step === 'revision' ? (
              <Button variant="primary" size="lg" loading={busy} onClick={submit} icon={<CircleCheck aria-hidden className="size-5" />}>
                Confirmar y enviar
              </Button>
            ) : step !== 'firma' ? (
              <Button variant="primary" size="lg" onClick={next}>
                Siguiente
                <ArrowRight aria-hidden className="size-5" />
              </Button>
            ) : null}
          </div>
        </nav>
      )}
    </Shell>
  );
}

function Welcome({ info, templateUrl, hasDraft, onStart }: { info: PublicInfo; templateUrl: string; hasDraft: boolean; onStart: () => void }) {
  return (
    <Card className="flex flex-col gap-5 p-5 sm:p-8">
      <div>
        <p className="text-ui font-medium text-accent-fg">{info.group.name}</p>
        <h1 className="mt-1 text-display font-bold tracking-[-0.02em]">Inscripción en el grupo scout</h1>
        <p className="mt-2 text-body text-fg-2">Rellena los datos de tu hijo o hija, revisa las autorizaciones y firma desde aquí. Te llevará unos 10 minutos.</p>
      </div>
      <ul className="flex flex-col gap-3 text-ui">
        {[
          ['Ten a mano', 'tu DNI/NIE, el del menor si tiene 14 años o más y, si quieres, su número de la Seguridad Social.'],
          ['Firmas una sola vez', 'con el dedo o el ratón. Antes verificamos tu correo con un código.'],
          ['Revisas el documento', 'completo antes de enviarlo y recibes una copia firmada por correo.'],
          ['Tus datos y documentos', `van solo a la documentación del grupo (${info.responsable.nombre}). Esta web no se queda con ningún documento ni guarda ningún dato personal.`],
          ['Firma con validez legal', 'firma electrónica conforme al Reglamento europeo eIDAS y a la Ley 6/2020: tiene plenos efectos jurídicos y sirve como prueba.'],
        ].map(([t, d]) => (
          <li key={t} className="flex gap-3">
            <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-yes" />
            <span>
              <strong className="font-semibold">{t}</strong> {d}
            </span>
          </li>
        ))}
      </ul>
      <Button variant="primary" size="lg" block onClick={onStart} icon={<ArrowRight aria-hidden className="size-5" />}>
        {hasDraft ? 'Continuar donde lo dejé' : 'Empezar'}
      </Button>
      <p className="text-center text-caption text-fg-3">
        <a href={templateUrl} target="_blank" rel="noopener noreferrer" className="underline">
          Ver el documento en blanco
        </a>{' '}
        ·{' '}
        <Link to="/privacidad" className="underline">
          Privacidad
        </Link>{' '}
        ·{' '}
        <a href={`${import.meta.env.BASE_URL}guia-de-usuario.pdf`} target="_blank" rel="noopener noreferrer" className="underline">
          Guía de uso
        </a>{' '}
        · Ronda {info.ronda}
      </p>
    </Card>
  );
}
