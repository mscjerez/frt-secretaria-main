/**
 * Inscripción de personas adultas (responsables, colaboradores y rutas).
 *
 * Firma la propia persona. Además de sus datos, acepta los compromisos de la plantilla
 * (confidencialidad, incorporación, protección a la infancia, DJP…) y adjunta en PDF el
 * Certificado de Delitos de Naturaleza Sexual (CNS), el título de Entorno Seguro y sus
 * titulaciones. Los PDF se comprueban aquí (tipo, tamaño, huella SHA-256) y en el servidor.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, CircleCheck, Download, ExternalLink, FileCheck2, FileText, Paperclip, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import {
  DOCUMENTOS,
  TIPOS,
  edad,
  hoyISO,
  inscripcionAdultoVacia,
  nombreRamaAdulto,
  normalizarInscripcionAdulto,
  pideConfidencialidadUsuarios,
  provinciaDeCP,
  ramasAdulto,
  validarAdulto,
  validarCompromisos,
  validarDocumentos,
  validarSalud,
  type DocumentoAdjunto,
  type Errores,
  type InscripcionAdulto,
  type TipoAdulto,
  type TipoDocumento,
} from '../../../shared/validation.ts';
import { api, ApiError, apiUrl, base64ToBytes, type PublicInfo } from '../../lib/api';
import { downloadBytes, fmtSize } from '../../lib/format';
import {
  COMPROMISOS_ADULTO,
  AUTORIZA_MEDICACION,
  AUTORIZA_URGENCIA,
  DECLARACION_ADULTO,
  DJP,
  IMAGENES_NO,
  IMAGENES_SI,
  MENSAJERIA,
  TRATAMIENTO,
} from '../../lib/legal';
import { PdfViewer } from '../../components/PdfViewer';
import { loadPdfjs } from '../../lib/pdfjs';
import { ChoiceGroup, CheckCard, Grid, Label, LegalText, Section } from '../../components/form';
import { Badge, Button, Card, ErrorNote, Input, Select, Textarea } from '../../components/ui';
import { toast } from '../../components/Toast';
import { Progress, Shell } from './layout';
import { SignStep, type EmailVerification } from './SignStep';

type StepId = 'inicio' | 'persona' | 'salud' | 'documentos' | 'compromisos' | 'firma' | 'revision' | 'enviado';
const STEPS: { id: StepId; label: string }[] = [
  { id: 'persona', label: 'Tus datos' },
  { id: 'salud', label: 'Salud' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'compromisos', label: 'Compromisos' },
  { id: 'firma', label: 'Firma' },
  { id: 'revision', label: 'Revisión' },
];
const ORDER: StepId[] = ['inicio', ...STEPS.map((s) => s.id), 'enviado'];

const STEP_OF_ERROR = (key: string): StepId =>
  key.startsWith('persona.') ? 'persona' : key.startsWith('salud.') ? 'salud' : key.startsWith('documentos') ? 'documentos' : 'compromisos';

/** Sugerencias de cargo o función. */
const CARGOS: Record<TipoAdulto, string[]> = {
  responsables: ['Responsable de rama', 'Coordinador/a de rama', 'Jefe/a de grupo', 'Subjefe/a de grupo', 'Secretaría', 'Tesorería', 'Consiliario/a'],
  colaboradores: ['Cocina', 'Intendencia', 'Mantenimiento', 'Transporte', 'Apoyo en campamentos', 'Secretaría', 'Tesorería'],
  rutas: [],
};

/** Un PDF elegido por la persona, ya comprobado. */
interface DocFile {
  id: string;
  tipo: TipoDocumento;
  descripcion: string;
  file: File | null;
  sha256: string;
  checking: boolean;
  error: string | null;
}

interface Preview {
  reviewToken: string;
  docId: string;
  pdf: Uint8Array;
  /** Declaración responsable (DJP): PDF aparte, firmado a la vez. */
  djp: Uint8Array;
  signature: string;
}
interface Done {
  docId: string;
  finalHash: string;
  filename: string;
  mail: { family: string; group: string };
  pdf: Uint8Array;
  djp: { filename: string; finalHash: string; pdf: Uint8Array };
}
type DoneResponse = Omit<Done, 'pdf' | 'djp'> & { pdf: string; djp: { filename: string; finalHash: string; pdf: string } };

/* Borrador en sessionStorage (sin los archivos, que no se pueden guardar ahí). */
const draftKey = (token: string) => `inscripcion-adulto:${token}`;
function loadDraft(token: string, tipo: TipoAdulto): { data: InscripcionAdulto; step: StepId } | null {
  try {
    const raw = sessionStorage.getItem(draftKey(token));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const step: StepId = ORDER.includes(parsed.step) && !['firma', 'revision', 'enviado'].includes(parsed.step) ? parsed.step : 'persona';
    return { data: normalizarInscripcionAdulto(parsed.data, tipo), step };
  } catch {
    return null;
  }
}

/* ------------------------------------------------- Comprobación de PDF */

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Este navegador no permite comprobar archivos. Abre el enlace con https o usa otro navegador.');
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Comprueba en el navegador que es un PDF (antes de enviarlo a comprobar al servidor). */
async function readPdf(file: File): Promise<{ sha256: string }> {
  const max = DOCUMENTOS.maxMB * 1024 * 1024;
  if (!file.size) throw new Error(`«${file.name}» está vacío.`);
  if (file.size > max) throw new Error(`«${file.name}» ocupa más de ${DOCUMENTOS.maxMB} MB.`);
  const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!looksPdf) throw new Error(`«${file.name}» no es un PDF. Los documentos tienen que estar en PDF.`);
  const buf = await file.arrayBuffer();
  const head = new TextDecoder('latin1').decode(new Uint8Array(buf.slice(0, 1024)));
  if (!head.startsWith('%PDF-')) throw new Error(`«${file.name}» no es un PDF válido.`);
  return { sha256: await sha256Hex(buf) };
}

/** Nombre que se envía (siempre .pdf). */
const pdfName = (f: File) => (/\.pdf$/i.test(f.name) ? f.name : `${f.name}.pdf`).slice(-120);

const toMeta = (docs: DocFile[]): DocumentoAdjunto[] =>
  docs
    .filter((d) => d.file && d.sha256 && !d.error)
    .map((d) => ({
      tipo: d.tipo,
      descripcion: d.tipo === 'titulo' ? d.descripcion : '',
      nombre: pdfName(d.file!),
      size: d.file!.size,
      sha256: d.sha256,
    }));

/** Orden fijo: CNS, Entorno Seguro y titulaciones (el mismo en los metadatos y en los archivos). */
const ordered = (docs: DocFile[]) => {
  const rank = { cns: 0, entorno: 1, titulo: 2 } as const;
  return [...docs].sort((a, b) => rank[a.tipo] - rank[b.tipo]);
};

/* =================================================================== */

export default function AdultRegistration({ token, info }: { token: string; info: PublicInfo }) {
  const tipo = info.kind as TipoAdulto;
  const draft = useMemo(() => loadDraft(token, tipo), [token, tipo]);
  const [data, setData] = useState<InscripcionAdulto>(() => draft?.data ?? inscripcionAdultoVacia(tipo));
  const [docs, setDocs] = useState<DocFile[]>([]);
  const [step, setStep] = useState<StepId>(draft ? draft.step : 'inicio');
  const [errors, setErrors] = useState<Errores>({});
  const [verification, setVerification] = useState<EmailVerification | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const documentos = useMemo(() => toMeta(ordered(docs)), [docs]);
  const fullData = useMemo<InscripcionAdulto>(() => ({ ...data, documentos }), [data, documentos]);

  useEffect(() => {
    const t = setTimeout(() => loadPdfjs().catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (step === 'enviado') return;
    try {
      sessionStorage.setItem(draftKey(token), JSON.stringify({ data: { ...data, documentos: [] }, step }));
    } catch {
      /* modo privado o sin espacio */
    }
  }, [data, step, token]);

  useEffect(() => {
    if (step === 'inicio' || step === 'enviado') return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [step]);

  const update = useCallback((fn: (d: InscripcionAdulto) => void) => {
    setData((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setPreview(null);
  }, []);
  const updateDocs = useCallback((fn: (d: DocFile[]) => DocFile[]) => {
    setDocs(fn);
    setPreview(null);
  }, []);

  const validateStep = (s: StepId): Errores => {
    if (s === 'persona') return validarAdulto(data.persona, tipo, info.parametros);
    if (s === 'salud') return validarSalud(data.salud);
    if (s === 'documentos') {
      const e = validarDocumentos(documentos, tipo);
      if (docs.some((d) => d.checking)) e['documentos'] = 'Espera a que terminen de comprobarse los documentos.';
      if (docs.some((d) => !d.file || d.error)) e['documentos'] = 'Quita los documentos con error o sin archivo.';
      docs.forEach((d) => {
        if (d.tipo === 'titulo' && d.file && !d.descripcion.trim()) e[`documentos.${d.id}`] = 'Indica qué titulación es.';
      });
      return e;
    }
    if (s === 'compromisos') return validarCompromisos(data.compromisos, tipo);
    return {};
  };

  // Al corregir un campo, su error desaparece.
  const prevState = useRef({ data, docs });
  useEffect(() => {
    if (prevState.current.data === data && prevState.current.docs === docs) return;
    prevState.current = { data, docs };
    setErrors((prev) => {
      const keys = Object.keys(prev);
      if (!keys.length) return prev;
      const fresh = validateStep(step);
      const kept: Errores = {};
      for (const k of keys) if (fresh[k]) kept[k] = fresh[k];
      return kept;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, docs]);

  const go = (s: StepId) => {
    setStep(s);
    setActionError(null);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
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
      const r = await api.post<{
        reviewToken: string;
        docId: string;
        pdf: string;
        djp: string;
      }>(`/api/public/${token}/preview`, {
        data: fullData,
        signature,
        emailToken: verification.token,
      });
      setPreview({
        reviewToken: r.reviewToken,
        docId: r.docId,
        pdf: base64ToBytes(r.pdf),
        djp: base64ToBytes(r.djp),
        signature,
      });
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
      form.append(
        'payload',
        JSON.stringify({
          data: fullData,
          signature: preview.signature,
          emailToken: verification.token,
          reviewToken: preview.reviewToken,
        }),
      );
      ordered(docs)
        .filter((d) => d.file && !d.error)
        .forEach((d, i) => form.append(`documento_${i}`, new Blob([d.file!], { type: 'application/pdf' }), pdfName(d.file!)));
      const r = await api.post<DoneResponse>(`/api/public/${token}/submit`, form);
      setDone({ ...r, pdf: base64ToBytes(r.pdf), djp: { ...r.djp, pdf: base64ToBytes(r.djp.pdf) } });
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
    } else if (e instanceof ApiError && e.code === 'invalid_document') {
      setPreview(null);
      go('documentos');
    }
    setActionError(e);
  }

  /* -------------------------------------------------------------- Vista */

  const stepIdx = STEPS.findIndex((s) => s.id === step);
  const ramaNombre = nombreRamaAdulto(tipo, data.persona.rama, info.parametros);
  const templateUrl = apiUrl(`/api/public/${token}/plantilla`);

  return (
    <Shell groupName={info.group.name} title={`Inscripción · ${TIPOS[tipo].nombre}`}>
      <div ref={topRef} className="scroll-mt-4" />
      {stepIdx >= 0 && <Progress steps={STEPS} current={stepIdx} />}

      {step === 'inicio' && <Welcome info={info} tipo={tipo} hasDraft={Boolean(draft)} templateUrl={templateUrl} onStart={() => go('persona')} />}
      {step === 'persona' && <StepPersona data={data} update={update} errors={errors} info={info} tipo={tipo} />}
      {step === 'salud' && <StepSaludAdulto data={data} update={update} errors={errors} info={info} />}
      {step === 'documentos' && (
        <StepDocumentos token={token} tipo={tipo} docs={docs} updateDocs={updateDocs} errors={errors} documentos={documentos} actionError={actionError} />
      )}
      {step === 'compromisos' && <StepCompromisos data={data} update={update} errors={errors} info={info} tipo={tipo} templateUrl={templateUrl} />}
      {step === 'firma' && (
        <SignStep
          token={token}
          signer={{
            ...data.persona,
            calidad: [TIPOS[tipo].singular, ramaNombre !== TIPOS[tipo].nombre ? ramaNombre : '', data.persona.cargo].filter(Boolean).join(' · '),
            pasoCorreo: 'Tus datos',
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
            <h2 className="text-title font-semibold">Revisa los documentos firmados</h2>
            <p className="mt-1 text-ui text-fg-2">
              Son dos documentos con tu firma: la inscripción con los compromisos y, aparte, la declaración responsable (DJP). Si hay algo que corregir,
              vuelve atrás: tendrás que firmar de nuevo. Al confirmar, se guardan en la unidad del grupo y te llega una copia por correo.
            </p>
            {documentos.length > 0 && (
              <p className="mt-2 text-caption text-fg-3">
                Se guardarán también {documentos.length} documento(s) PDF:{' '}
                {documentos.map((d) => (d.tipo === 'titulo' ? d.descripcion : d.tipo === 'cns' ? 'CNS' : 'Entorno Seguro')).join(', ')}.
              </p>
            )}
          </Card>
          <h3 className="text-ui font-semibold text-fg-2">1. Inscripción y compromisos</h3>
          <div className="-mx-4 rounded-none bg-surface-2 sm:mx-0 sm:rounded-2xl">
            <PdfViewer data={preview.pdf} />
          </div>
          <h3 className="text-ui font-semibold text-fg-2">2. Declaración responsable (DJP)</h3>
          <div className="-mx-4 rounded-none bg-surface-2 sm:mx-0 sm:rounded-2xl">
            <PdfViewer data={preview.djp} />
          </div>
          <ErrorNote error={actionError} />
        </div>
      )}
      {step === 'enviado' && done && (
        <Card className="flex flex-col items-center gap-4 p-6 text-center sm:p-10">
          <CircleCheck aria-hidden className="size-14 text-yes" />
          <h1 className="text-display font-bold tracking-[-0.02em]">¡Inscripción enviada!</h1>
          <p className="max-w-md text-body text-fg-2">
            Hemos guardado los documentos firmados y tus certificados en {info.group.name}.{' '}
            {done.mail.family === 'enviado'
              ? 'Te hemos enviado una copia por correo.'
              : 'No hemos podido enviarte la copia por correo: descárgala ahora.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="primary" size="lg" icon={<Download aria-hidden className="size-5" />} onClick={() => downloadBytes(done.pdf, done.filename)}>
              Descargar inscripción
            </Button>
            <Button variant="secondary" size="lg" icon={<Download aria-hidden className="size-5" />} onClick={() => downloadBytes(done.djp.pdf, done.djp.filename)}>
              Descargar DJP
            </Button>
          </div>
          <div className="w-full max-w-md rounded-xl bg-surface-2 p-3 text-start text-caption text-fg-2">
            <p>
              <strong>Identificador:</strong> {done.docId}
            </p>
            <p className="break-all">
              <strong>Huella SHA-256 (inscripción):</strong> <span className="font-mono">{done.finalHash}</span>
            </p>
            <p className="break-all">
              <strong>Huella SHA-256 (DJP):</strong> <span className="font-mono">{done.djp.finalHash}</span>
            </p>
          </div>
        </Card>
      )}

      {step !== 'inicio' && step !== 'enviado' && (
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
          <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
            <Button variant="secondary" size="lg" onClick={back} disabled={busy || step === 'persona'} icon={<ArrowLeft aria-hidden className="size-5" />}>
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

/* ------------------------------------------------------------- Inicio */

function Welcome({
  info,
  tipo,
  hasDraft,
  templateUrl,
  onStart,
}: {
  info: PublicInfo;
  tipo: TipoAdulto;
  hasDraft: boolean;
  templateUrl: string;
  onStart: () => void;
}) {
  const obligatorios = TIPOS[tipo].documentosObligatorios;
  return (
    <Card className="flex flex-col gap-5 p-5 sm:p-8">
      <div>
        <p className="text-ui font-medium text-accent-fg">{info.group.name}</p>
        <h1 className="mt-1 text-display font-bold tracking-[-0.02em]">Inscripción de {TIPOS[tipo].nombre.toLowerCase()}</h1>
        <p className="mt-2 text-body text-fg-2">
          Rellena tus datos, adjunta tus documentos, acepta los compromisos y firma desde aquí. Te llevará unos 15 minutos.
        </p>
      </div>
      <ul className="flex flex-col gap-3 text-ui">
        {[
          ['Ten a mano', 'tu DNI/NIE y, si quieres, tu número de la Seguridad Social.'],
          [
            'Documentos en PDF',
            obligatorios
              ? 'el Certificado de Delitos de Naturaleza Sexual (CNS) y el título de Entorno Seguro son obligatorios. Si tienes titulaciones (MATL, DATL, manipulador/a de alimentos…), puedes añadirlas.'
              : 'si los tienes, puedes adjuntar el Certificado de Delitos de Naturaleza Sexual (CNS), el título de Entorno Seguro y tus titulaciones (MATL, DATL, manipulador/a de alimentos…).',
          ],
          [
            'Firmas una sola vez',
            'con el dedo o el ratón: la inscripción, los compromisos y la declaración responsable de no tener antecedentes penales (DJP).',
          ],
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

/* ---------------------------------------------------------- Tus datos */

interface StepProps {
  data: InscripcionAdulto;
  update: (fn: (d: InscripcionAdulto) => void) => void;
  errors: Errores;
  info: PublicInfo;
}

function StepPersona({ data, update, errors, info, tipo }: StepProps & { tipo: TipoAdulto }) {
  const a = data.persona;
  const params = info.parametros;
  const edadHoy = a.fechaNacimiento ? edad(a.fechaNacimiento, new Date()) : null;
  const f = (k: keyof typeof a) => ({
    id: `f-persona.${k}`,
    value: a[k],
    error: errors[`persona.${k}`],
    onChange: (e: { target: { value: string } }) => update((d) => void (d.persona[k] = e.target.value)),
  });
  const ramas = ramasAdulto(tipo, params);

  return (
    <div className="flex flex-col gap-4">
      <Section
        title="Tus datos"
        description={`Te inscribes en ${info.group.name}${info.group.sede ? ` · ${info.group.sede}` : ''} como ${TIPOS[tipo].singular.toLowerCase()}.`}
      >
        <Grid>
          <Input label={<Label required>Nombre</Label>} autoComplete="given-name" {...f('nombre')} />
          <Input label={<Label required>Apellidos</Label>} autoComplete="family-name" {...f('apellidos')} />
        </Grid>
        <Grid>
          <Input
            label={<Label required>Fecha de nacimiento</Label>}
            type="date"
            max={hoyISO()}
            autoComplete="bday"
            {...f('fechaNacimiento')}
            hint={edadHoy !== null && edadHoy >= 0 ? `Tienes ${edadHoy} años.` : undefined}
          />
          <ChoiceGroup
            id="f-persona.sexo"
            label={<Label required>Sexo</Label>}
            value={a.sexo}
            onChange={(v) => update((d) => void (d.persona.sexo = v))}
            options={params.sexos.map((s) => ({ value: s, label: s }))}
            error={errors['persona.sexo']}
          />
        </Grid>
        <Input label={<Label required>DNI / NIE</Label>} autoCapitalize="characters" autoComplete="off" placeholder="12345678Z" {...f('dni')} />
        {tipo === 'responsables' && (
          <ChoiceGroup
            id="f-persona.rama"
            label={<Label required>Rama</Label>}
            value={a.rama}
            onChange={(v) => update((d) => void (d.persona.rama = v))}
            columns={ramas.length > 4 ? 3 : 2}
            options={ramas.map((r) => ({ value: r.id, label: r.nombre }))}
            error={errors['persona.rama']}
            hint="Si no estás en una rama concreta (kraal, jefatura…), elige «Equipo de grupo»."
          />
        )}
        {tipo === 'colaboradores' && (
          <Select label={<Label optional>Rama con la que colaboras</Label>} {...f('rama')}>
            <option value="">Ninguna en concreto</option>
            {ramas.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
              </option>
            ))}
          </Select>
        )}
        {tipo !== 'rutas' && (
          <>
            <SelectOrOther
              id="f-persona.cargo"
              label={<Label required>{tipo === 'colaboradores' ? 'Función en el grupo' : 'Cargo en el grupo'}</Label>}
              options={CARGOS[tipo]}
              value={a.cargo}
              error={errors['persona.cargo']}
              hint="Aparece en el acuerdo de confidencialidad."
              otherLabel={tipo === 'colaboradores' ? '¿Qué función?' : '¿Qué cargo?'}
              maxLength={60}
              onChange={(v) => update((d) => void (d.persona.cargo = v))}
            />
          </>
        )}
      </Section>

      <Section title="Domicilio y contacto">
        <Input label={<Label required>Dirección</Label>} autoComplete="street-address" placeholder="Calle, número, piso" {...f('direccion')} />
        <Grid cols={3}>
          <Input
            label={<Label required>Código postal</Label>}
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            {...f('cp')}
            onChange={(e) => {
              const cp = e.target.value.replace(/\D/g, '').slice(0, 5);
              update((d) => {
                d.persona.cp = cp;
                const prov = provinciaDeCP(cp);
                if (prov) d.persona.provincia = prov;
              });
            }}
          />
          <Input label={<Label required>Localidad</Label>} autoComplete="address-level2" {...f('localidad')} />
          <Input label={<Label required>Provincia</Label>} autoComplete="address-level1" {...f('provincia')} />
        </Grid>
        <Grid>
          <Input label={<Label required>Móvil</Label>} type="tel" inputMode="tel" autoComplete="tel" {...f('movil')} />
          <Input label={<Label optional>Teléfono fijo</Label>} type="tel" inputMode="tel" autoComplete="off" {...f('telefonoFijo')} />
        </Grid>
        <Grid>
          <Input
            label={<Label required>Correo electrónico</Label>}
            type="email"
            inputMode="email"
            autoComplete="email"
            hint="Lo verificaremos con un código y te enviaremos aquí la copia firmada."
            {...f('email')}
          />
          <Input
            label={<Label optional>Nº de la Seguridad Social</Label>}
            inputMode="numeric"
            autoComplete="off"
            placeholder="12 cifras"
            hint="Número de afiliación. Si no lo sabes, déjalo en blanco."
            {...f('nss')}
          />
        </Grid>
        <Input label={<Label required>Fecha de ingreso en el grupo</Label>} type="date" {...f('fechaIngreso')} />
      </Section>
    </div>
  );
}

/* --------------------------------------------------------------- Salud */

function StepSaludAdulto({ data, update, errors, info }: StepProps) {
  const f = (k: keyof InscripcionAdulto['salud']) => ({
    id: `f-salud.${k}`,
    value: data.salud[k],
    error: errors[`salud.${k}`],
    onChange: (e: { target: { value: string } }) => update((d) => void (d.salud[k] = e.target.value)),
  });
  const area = (k: keyof InscripcionAdulto['salud'], label: string, placeholder?: string) => (
    <Textarea
      label={<Label optional>{label}</Label>}
      rows={3}
      maxLength={1000}
      placeholder={placeholder ?? 'Si no hay nada que indicar, déjalo en blanco.'}
      {...f(k)}
    />
  );
  return (
    <Section title="Datos sanitarios" description="Nos ayudan a actuar bien si te pasa algo durante las actividades. Se tratan con confidencialidad.">
      <Grid>
        <Input label={<Label optional>Peso (kg)</Label>} inputMode="decimal" placeholder="70" {...f('peso')} />
        <Select label={<Label optional>Grupo sanguíneo</Label>} {...f('grupoSanguineo')}>
          <option value="">Sin indicar</option>
          {info.parametros.gruposSanguineos.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </Select>
      </Grid>
      {area('enfermedades', 'Enfermedades y tratamiento que sigues')}
      {area('alergias', 'Alergias (alimentos, medicamentos, ambientales…)')}
      {area('problemasLeves', 'Problemas leves comunes y su tratamiento', 'Dolores de cabeza, resfriados, esguinces… y qué tomas en esos casos.')}
      {area('atencionEspecial', '¿Requieres alguna atención especial?')}
      {area('observaciones', 'Otras observaciones')}
    </Section>
  );
}

/* ---------------------------------------------------------- Documentos */

let nextId = 1;

function StepDocumentos({
  token,
  tipo,
  docs,
  updateDocs,
  errors,
  documentos,
  actionError,
}: {
  token: string;
  tipo: TipoAdulto;
  docs: DocFile[];
  updateDocs: (fn: (d: DocFile[]) => DocFile[]) => void;
  errors: Errores;
  documentos: DocumentoAdjunto[];
  actionError: unknown;
}) {
  const obligatorio = TIPOS[tipo].documentosObligatorios;
  const titulos = docs.filter((d) => d.tipo === 'titulo');

  /** Elige un archivo para un hueco (lo crea si no existe) y lo comprueba aquí y en el servidor. */
  const choose = async (slot: { id?: string; tipo: TipoDocumento }, file: File) => {
    const id = slot.id ?? `d${nextId++}`;
    const patch = (p: Partial<DocFile>) => updateDocs((list) => list.map((d) => (d.id === id ? { ...d, ...p } : d)));
    updateDocs((list) => {
      const base: DocFile = {
        id,
        tipo: slot.tipo,
        descripcion: '',
        file,
        sha256: '',
        checking: true,
        error: null,
      };
      const existing = list.find((d) => d.id === id);
      return existing ? list.map((d) => (d.id === id ? { ...base, descripcion: d.descripcion } : d)) : [...list, base];
    });
    try {
      const { sha256 } = await readPdf(file);
      if (docs.some((d) => d.id !== id && d.sha256 === sha256)) throw new Error('Ya has adjuntado ese mismo archivo.');
      const form = new FormData();
      form.append('documento', new Blob([file], { type: 'application/pdf' }), pdfName(file));
      const r = await api.post<{ sha256: string }>(`/api/public/${token}/documents/check`, form);
      if (r.sha256 !== sha256) throw new Error('El archivo ha cambiado mientras se comprobaba. Vuelve a elegirlo.');
      patch({ sha256, checking: false, error: null });
    } catch (e) {
      patch({
        checking: false,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  };
  const remove = (id: string) => updateDocs((list) => list.filter((d) => d.id !== id));

  return (
    <div className="flex flex-col gap-4">
      <Section
        title="Certificados"
        description={
          obligatorio
            ? 'Obligatorios para trabajar con menores. Súbelos en PDF tal como te los dieron (no hace falta escanearlos si los tienes en digital).'
            : 'Como colaborador/a no son obligatorios, pero si los tienes, adjúntalos.'
        }
      >
        <DocSlot
          id="f-documentos.cns"
          title={DOCUMENTOS.nombres.cns}
          help="Lo pides gratis en la sede electrónica del Ministerio de Justicia (con certificado digital, Cl@ve o en persona)."
          required={obligatorio}
          doc={docs.find((d) => d.tipo === 'cns')}
          error={errors['documentos.cns']}
          onChoose={(file, id) => choose({ id, tipo: 'cns' }, file)}
          onRemove={remove}
        />
        <DocSlot
          id="f-documentos.entorno"
          title={DOCUMENTOS.nombres.entorno}
          help="El certificado del curso «Scouts MSC, Entorno Seguro»."
          required={obligatorio}
          doc={docs.find((d) => d.tipo === 'entorno')}
          error={errors['documentos.entorno']}
          onChoose={(file, id) => choose({ id, tipo: 'entorno' }, file)}
          onRemove={remove}
        />
      </Section>

      <Section title="Titulaciones" description="Opcional. Añade tus títulos: MATL, DATL, manipulador/a de alimentos, primeros auxilios…">
        {titulos.map((d, i) => (
          <div key={d.id} className="flex flex-col gap-3 rounded-xl border border-line p-3.5">
            <SelectOrOther
              id={`f-documentos.${d.id}`}
              label={<Label required>Titulación {i + 1}</Label>}
              options={DOCUMENTOS.titulos}
              value={d.descripcion}
              error={errors[`documentos.${d.id}`]}
              otherLabel="¿Qué titulación?"
              maxLength={60}
              onChange={(v) => updateDocs((list) => list.map((x) => (x.id === d.id ? { ...x, descripcion: v } : x)))}
            />
            <DocSlot title="Archivo PDF" doc={d} onChoose={(file) => choose({ id: d.id, tipo: 'titulo' }, file)} onRemove={remove} compact />
          </div>
        ))}
        {titulos.length < DOCUMENTOS.maxTitulos && <AddTitulo onChoose={(file) => choose({ tipo: 'titulo' }, file)} first={titulos.length === 0} />}
        {errors['documentos.titulo'] && <p className="text-caption font-medium text-no-fg">{errors['documentos.titulo']}</p>}
      </Section>

      {errors['documentos'] && <ErrorNote error={errors['documentos']} />}
      <ErrorNote error={actionError} />
      <p className="text-caption text-fg-3">
        Solo PDF, hasta {DOCUMENTOS.maxMB} MB cada uno. Comprobamos cada archivo al elegirlo. Se guardan sin modificar en la unidad del grupo junto a tu
        inscripción (el CNS y los títulos, en sus carpetas) y te llega una copia por correo. {documentos.length > 0 && `Llevas ${documentos.length} documento(s) listo(s).`}
      </p>
    </div>
  );
}

function FilePicker({
  onChoose,
  children,
  variant = 'secondary',
}: {
  onChoose: (f: File) => void;
  children: React.ReactNode;
  variant?: 'secondary' | 'primary' | 'ghost';
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onChoose(f);
        }}
      />
      <Button variant={variant} size="sm" icon={<Paperclip aria-hidden className="size-4" />} onClick={() => ref.current?.click()}>
        {children}
      </Button>
    </>
  );
}

function AddTitulo({ onChoose, first }: { onChoose: (f: File) => void; first: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Plus aria-hidden className="size-4 text-fg-3" />
      <FilePicker onChoose={onChoose}>{first ? 'Añadir una titulación' : 'Añadir otra titulación'}</FilePicker>
    </div>
  );
}

function DocSlot({
  id,
  title,
  help,
  required,
  doc,
  error,
  onChoose,
  onRemove,
  compact,
}: {
  id?: string;
  title: string;
  help?: string;
  required?: boolean;
  doc?: DocFile;
  error?: string;
  onChoose: (f: File, id?: string) => void;
  onRemove: (id: string) => void;
  compact?: boolean;
}) {
  return (
    <div id={id} className={compact ? 'flex flex-col gap-2' : 'flex flex-col gap-2 rounded-xl border border-line p-3.5'}>
      {!compact && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-ui font-medium">{title}</p>
          {required ? <Badge tone="warn">Obligatorio</Badge> : <Badge>Opcional</Badge>}
        </div>
      )}
      {help && !compact && <p className="text-caption text-fg-3">{help}</p>}
      {doc?.file ? (
        <div className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
          {doc.checking ? (
            <span className="size-5 shrink-0 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-label="Comprobando" />
          ) : doc.error ? (
            <FileText aria-hidden className="size-5 shrink-0 text-no-fg" />
          ) : (
            <FileCheck2 aria-hidden className="size-5 shrink-0 text-yes" />
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-ui font-medium">{doc.file.name}</span>
            <span className={doc.error ? 'text-caption font-medium text-no-fg' : 'text-caption text-fg-3'}>
              {doc.checking ? 'Comprobando…' : doc.error ? doc.error : `${fmtSize(doc.file.size)} · PDF comprobado`}
            </span>
          </span>
          <FilePicker variant="ghost" onChoose={(f) => onChoose(f, doc.id)}>
            <span className="max-sm:sr-only">Cambiar</span>
          </FilePicker>
          <Button size="sm" variant="ghost" icon={<Trash2 aria-hidden className="size-4" />} onClick={() => onRemove(doc.id)}>
            <span className="max-sm:sr-only">Quitar</span>
          </Button>
        </div>
      ) : (
        <div>
          <FilePicker onChoose={(f) => onChoose(f)}>Subir PDF</FilePicker>
        </div>
      )}
      {error && <p className="text-caption font-medium text-no-fg">{error}</p>}
    </div>
  );
}

/* --------------------------------------------------------- Compromisos */

function StepCompromisos({ data, update, errors, info, tipo, templateUrl }: StepProps & { tipo: TipoAdulto; templateUrl: string }) {
  const c = data.compromisos;
  const set =
    <K extends keyof typeof c>(k: K) =>
    (v: (typeof c)[K]) =>
      update((d) => void (d.compromisos[k] = v));
  const fullDoc = (
    <a href={templateUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-accent-fg underline">
      Leer el documento completo (PDF) <ExternalLink aria-hidden className="size-3.5" />
    </a>
  );
  const compromiso = (k: keyof typeof COMPROMISOS_ADULTO & keyof typeof c) => (
    <CheckCard id={`f-compromisos.${k}`} checked={c[k] as boolean} onChange={set(k) as (v: boolean) => void} error={errors[`compromisos.${k}`]} required>
      <strong className="font-semibold">{COMPROMISOS_ADULTO[k].titulo}. </strong>
      {COMPROMISOS_ADULTO[k].resumen} He leído el documento y lo acepto.
    </CheckCard>
  );

  return (
    <div className="flex flex-col gap-4">
      <Section title="Declaración y autorizaciones médicas">
        <CheckCard id="f-compromisos.declaracion" checked={c.declaracion} onChange={set('declaracion')} error={errors['compromisos.declaracion']} required>
          <strong className="font-semibold">Acepto la declaración: </strong>
          {DECLARACION_ADULTO}
        </CheckCard>
        <p className="text-ui font-medium">Autorizo (marca las que quieras autorizar):</p>
        <CheckCard checked={c.urgenciaMedica} onChange={set('urgenciaMedica')}>
          {AUTORIZA_URGENCIA}
        </CheckCard>
        <CheckCard checked={c.medicacion} onChange={set('medicacion')}>
          {AUTORIZA_MEDICACION}
        </CheckCard>
      </Section>

      <Section title="Grupos de mensajería" description="WhatsApp, Telegram u otras apps: grupos de trabajo, canales y listas de difusión de la Delegación.">
        <LegalText summary="Leer la información completa">
          {MENSAJERIA.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </LegalText>
        <ChoiceGroup
          id="f-compromisos.mensajeria"
          label={<Label required>Tu decisión</Label>}
          value={c.mensajeria}
          onChange={set('mensajeria')}
          options={[
            {
              value: 'si',
              label: 'Sí consiento',
              description: 'Me podéis incluir en grupos y listas de difusión.',
            },
            {
              value: 'no',
              label: 'No consiento',
              description: 'No quiero que me incluyáis.',
            },
          ]}
          error={errors['compromisos.mensajeria']}
        />
      </Section>

      <Section title="Imágenes y protección de datos">
        <ChoiceGroup
          id="f-compromisos.imagenes"
          label={<Label required>Fotos y vídeos durante las actividades</Label>}
          value={c.imagenes}
          onChange={set('imagenes')}
          options={[
            {
              value: 'si',
              label: 'Sí autorizo',
              description: IMAGENES_SI.replace(/^Sí autorizo /, 'La '),
            },
            {
              value: 'no',
              label: 'No autorizo',
              description: IMAGENES_NO.replace(/^No autorizo /, 'La '),
            },
          ]}
          error={errors['compromisos.imagenes']}
        />
        <div className="rounded-xl bg-surface-2 p-3.5 text-caption leading-relaxed text-fg-2">
          <p className="mb-1 font-semibold text-fg">Información básica sobre protección de datos</p>
          <p>
            <strong>Responsable:</strong> {info.responsable.nombre} (CIF {info.responsable.cif}). <strong>Finalidad:</strong> gestión de los socios y del
            voluntariado, coordinación y comunicaciones. <strong>Legitimación:</strong> tu consentimiento (art. 6.1.a RGPD) y, para los datos de salud, tu
            consentimiento explícito (art. 9.2.a). <strong>Destinatarios:</strong> no se ceden a terceros salvo obligación legal. <strong>Derechos:</strong>{' '}
            acceso, rectificación, supresión, limitación, oposición y portabilidad en {info.responsable.email}. Puedes reclamar ante la AEPD (www.aepd.es).
          </p>
        </div>
        <LegalText summary="Leer la información completa">
          {TRATAMIENTO.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </LegalText>
        <CheckCard id="f-compromisos.informado" checked={c.informado} onChange={set('informado')} error={errors['compromisos.informado']} required>
          He sido informado/a y autorizo expresamente el tratamiento de mis datos, incluidos los de salud.
        </CheckCard>
      </Section>

      <Section title="Compromisos con la Delegación" description={<>Forman parte del documento que vas a firmar. {fullDoc}</>}>
        {compromiso('confidencialidad')}
        {compromiso('incorporacion')}
        {compromiso('proteccionInfancia')}
        {pideConfidencialidadUsuarios(tipo) && compromiso('confidencialidadUsuarios')}
      </Section>

      <Section
        title="Declaración responsable de no tener antecedentes penales (DJP)"
        description="Obligatoria para todas las personas adultas que participan en las actividades (Ley 45/2015, de voluntariado)."
        aside={<ShieldCheck aria-hidden className="size-6 text-fg-3" />}
      >
        <div className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-xl bg-surface-2 p-3.5 text-caption leading-relaxed text-fg-2">
          {DJP.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
        <CheckCard id="f-compromisos.djp" checked={c.djp} onChange={set('djp')} error={errors['compromisos.djp']} required>
          <strong className="font-semibold">Declaro bajo mi responsabilidad</strong> que lo anterior es cierto y firmo la declaración responsable.
        </CheckCard>
      </Section>
    </div>
  );
}

const OTROS = '__otros__';

/**
 * Desplegable con las opciones habituales y «Otros», que abre un campo de texto. Sustituye a
 * <datalist>, que tras elegir una opción solo enseña las que coinciden con lo escrito.
 * Lo que se guarda es siempre el texto (la opción elegida o lo escrito en «Otros»).
 */
function SelectOrOther({
  id,
  label,
  options,
  value,
  error,
  hint,
  otherLabel,
  maxLength,
  onChange,
}: {
  id: string;
  label: ReactNode;
  options: readonly string[];
  value: string;
  error?: string;
  hint?: ReactNode;
  otherLabel: string;
  maxLength: number;
  onChange: (v: string) => void;
}) {
  const [otros, setOtros] = useState(() => value !== '' && !options.includes(value));
  const selected = otros ? OTROS : options.includes(value) ? value : '';
  return (
    <div className="flex flex-col gap-3">
      <Select
        id={otros ? `${id}-tipo` : id}
        label={label}
        hint={otros ? undefined : hint}
        error={otros ? undefined : error}
        value={selected}
        onChange={(e) => {
          const v = e.target.value;
          if (v === OTROS) {
            setOtros(true);
            onChange('');
          } else {
            setOtros(false);
            onChange(v);
          }
        }}
      >
        <option value="" disabled>
          Elige una opción
        </option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
        <option value={OTROS}>Otros</option>
      </Select>
      {otros && (
        <Input
          id={id}
          label={<Label required>{otherLabel}</Label>}
          value={value}
          maxLength={maxLength}
          autoComplete="off"
          hint={hint}
          error={error}
          autoFocus
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
