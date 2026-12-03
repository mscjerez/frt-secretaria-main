/**
 * Segunda firma de una inscripción de menores, con el enlace personal que llega por correo:
 *  - 'menor': el propio menor (14 años o más) firma su consentimiento (págs. 4 y 5).
 *  - 'tutor': con custodia compartida, el otro tutor firma la inscripción con sus respuestas.
 *
 * El enlace llegó a su correo: no se pide código. Firma → revisa el PDF → confirma.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { CircleCheck, Download, Link2Off, PenLine, Send } from 'lucide-react';
import {
  autorizacionesMenorVacias,
  normalizarInscripcion,
  validarAutorizaciones,
  validarAutorizacionesMenor,
  type AutorizacionesMenor,
  type Errores,
  type Inscripcion,
  type Parametros,
} from '../../../shared/validation.ts';
import { api, ApiError, base64ToBytes, type PublicInfo } from '../../lib/api';
import { downloadBytes, fmtDate } from '../../lib/format';
import { IMAGENES_NO, IMAGENES_SI, MENSAJERIA, TRATAMIENTO } from '../../lib/legal';
import { CheckCard, ChoiceGroup, Label, LegalText, Section } from '../../components/form';
import { PdfViewer } from '../../components/PdfViewer';
import { SignaturePad, type SignaturePadHandle } from '../../components/SignaturePad';
import { Button, Card, ErrorNote, Spinner } from '../../components/ui';
import { toast } from '../../components/Toast';
import { Shell } from './layout';
import { StepAutorizaciones } from './steps';

interface FirmaInfo {
  rol: 'menor' | 'tutor';
  group: { name: string; sede: string };
  firmante: { nombre: string; apellidos: string; dni: string; email: string };
  menor: { nombre: string; apellidos: string };
  inscripcion: { nombre: string; parentesco: string; signedAt: string; docId: string };
  /** Solo para el otro tutor: los datos de la inscripción (no los puede cambiar). */
  data?: Inscripcion;
  parentesco?: string;
  parametros: Parametros;
  responsable: PublicInfo['responsable'];
  ronda: string;
  caducaEn: string;
}
interface Preview {
  reviewToken: string;
  pdf: Uint8Array;
  signature: string;
}
interface Done {
  docId: string;
  finalHash: string;
  filename: string;
  mail: { family: string; group: string };
  pdf: Uint8Array;
}

export default function SignLinkPage() {
  const { token = '' } = useParams();
  const [info, setInfo] = useState<FirmaInfo | null>(null);
  const [loadError, setLoadError] = useState<ApiError | Error | null>(null);
  const [menorA, setMenorA] = useState<AutorizacionesMenor>(autorizacionesMenorVacias());
  const [tutorData, setTutorData] = useState<Inscripcion | null>(null);
  const [errors, setErrors] = useState<Errores>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [sigEmpty, setSigEmpty] = useState(true);
  const [sigError, setSigError] = useState<string | null>(null);
  const padRef = useRef<SignaturePadHandle>(null);

  useEffect(() => {
    api
      .get<FirmaInfo>(`/api/firma/${token}`)
      .then((r) => {
        setInfo(r);
        // Parte de las respuestas de quien firmó primero; puede cambiarlas.
        if (r.rol === 'tutor' && r.data) setTutorData(normalizarInscripcion(r.data));
      })
      .catch(setLoadError);
  }, [token]);

  const publicInfo = useMemo<PublicInfo | null>(
    () => (info ? { kind: 'menores', group: info.group, parametros: info.parametros, ronda: info.ronda, responsable: info.responsable, today: '' } : null),
    [info],
  );

  const autorizaciones = () => (info?.rol === 'menor' ? menorA : tutorData?.autorizaciones);

  const showErrors = (e: Errores) => {
    setErrors(e);
    const el = document.getElementById(`f-${Object.keys(e)[0]}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('Revisa las respuestas marcadas.', 'error');
  };

  const sign = async () => {
    if (!info) return;
    const e = info.rol === 'menor' ? validarAutorizacionesMenor(menorA) : validarAutorizaciones(tutorData!.autorizaciones);
    if (Object.keys(e).length) return showErrors(e);
    setErrors({});
    const png = padRef.current?.toPng();
    if (!png) return setSigError('Firma en el recuadro antes de continuar.');
    setBusy(true);
    setActionError(null);
    try {
      const r = await api.post<{ reviewToken: string; pdf: string }>(`/api/firma/${token}/preview`, { autorizaciones: autorizaciones(), signature: png });
      setPreview({ reviewToken: r.reviewToken, pdf: base64ToBytes(r.pdf), signature: png });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!preview) return;
    setBusy(true);
    setActionError(null);
    try {
      const r = await api.post<Omit<Done, 'pdf'> & { pdf: string }>(`/api/firma/${token}/submit`, {
        autorizaciones: autorizaciones(),
        signature: preview.signature,
        reviewToken: preview.reviewToken,
      });
      setDone({ ...r, pdf: base64ToBytes(r.pdf) });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleError = (err: unknown) => {
    if (err instanceof ApiError && err.code === 'validation' && err.data?.errors) {
      setPreview(null);
      return showErrors(err.data.errors as Errores);
    }
    if (err instanceof ApiError && (err.code === 'review_expired' || err.code === 'review_mismatch')) setPreview(null);
    setActionError(err);
  };

  if (loadError) {
    return (
      <Shell title="Firma">
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <Link2Off aria-hidden className="size-12 text-fg-3" />
          <h1 className="text-heading font-semibold">No se puede firmar con este enlace</h1>
          <p className="max-w-md text-body text-fg-2">{loadError.message}</p>
        </Card>
      </Shell>
    );
  }
  if (!info || !publicInfo) return <Spinner />;

  const menorNombre = `${info.menor.nombre} ${info.menor.apellidos}`.trim();
  const esMenor = info.rol === 'menor';
  const title = esMenor ? 'Tu consentimiento' : 'Firma de la inscripción';

  if (done) {
    return (
      <Shell title={title} groupName={info.group.name}>
        <Card className="flex flex-col items-center gap-4 p-6 text-center sm:p-10">
          <CircleCheck aria-hidden className="size-14 text-yes" />
          <h1 className="text-display font-bold tracking-[-0.02em]">¡Firmado!</h1>
          <p className="max-w-md text-body text-fg-2">
            Hemos guardado el documento en {info.group.name}.{' '}
            {done.mail.family === 'enviado' ? 'Te hemos enviado una copia por correo.' : 'No hemos podido enviarte la copia por correo: descárgala ahora.'}
          </p>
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
        </Card>
      </Shell>
    );
  }

  if (preview) {
    return (
      <Shell title={title} groupName={info.group.name}>
        <Section title="Revisa el documento" description="Comprueba que todo está bien. Al confirmar se guarda en el grupo y te llega una copia por correo.">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="primary" size="lg" loading={busy} onClick={submit} icon={<Send aria-hidden className="size-5" />}>
              Confirmar y enviar
            </Button>
            <Button size="lg" variant="ghost" disabled={busy} onClick={() => setPreview(null)}>
              Volver y cambiar
            </Button>
          </div>
          <ErrorNote error={actionError} />
        </Section>
        <PdfViewer data={preview.pdf} />
      </Shell>
    );
  }

  return (
    <Shell title={title} groupName={info.group.name}>
      <Section title={esMenor ? `Hola, ${info.firmante.nombre}` : `Hola, ${info.firmante.nombre} ${info.firmante.apellidos}`}>
        <p className="text-body text-fg-2">
          {esMenor ? (
            <>
              {info.inscripcion.nombre} ({info.inscripcion.parentesco.toLowerCase()}) te ha inscrito en <strong>{info.group.name}</strong>. Como tienes 14 años o más, la ley te
              pide que des tú mismo/a tu consentimiento sobre los grupos de mensajería, las imágenes y el tratamiento de tus datos.
            </>
          ) : (
            <>
              {info.inscripcion.nombre} ({info.inscripcion.parentesco.toLowerCase()}) ha firmado el {fmtDate(info.inscripcion.signedAt)} la inscripción de{' '}
              <strong>{menorNombre}</strong> en <strong>{info.group.name}</strong>. Con custodia compartida también tienes que firmarla tú
              {info.parentesco ? ` (${info.parentesco.toLowerCase()})` : ''}. Los datos no se pueden cambiar; tus respuestas a las autorizaciones, sí.
            </>
          )}
        </p>
        <p className="text-caption text-fg-3">Este enlace es personal y vale hasta el {fmtDate(info.caducaEn)}.</p>
      </Section>

      {!esMenor && tutorData && <ResumenInscripcion data={tutorData} parametros={info.parametros} />}

      {esMenor ? (
        <ConsentimientoMenor a={menorA} setA={setMenorA} errors={errors} responsable={info.responsable} />
      ) : (
        tutorData && (
          <StepAutorizaciones
            data={tutorData}
            update={(fn) =>
              setTutorData((d) => {
                const c = structuredClone(d!);
                fn(c);
                return c;
              })
            }
            errors={errors}
            info={publicInfo}
          />
        )
      )}

      <Section title="Firma" description="Firma como lo harías en papel. Después podrás revisar el documento antes de enviarlo." aside={<PenLine aria-hidden className="size-6 text-fg-3" />}>
        <div className="rounded-xl bg-surface-2 p-3.5 text-ui">
          <p className="font-semibold">
            {info.firmante.nombre} {info.firmante.apellidos}
          </p>
          <p className="text-fg-2">
            {info.firmante.dni ? `DNI/NIE ${info.firmante.dni} · ` : ''}
            {info.firmante.email}
          </p>
        </div>
        <SignaturePad ref={padRef} onChange={(e) => (setSigEmpty(e), e || setSigError(null))} error={sigError} />
        <p className="text-caption leading-relaxed text-fg-3">
          Tu firma se estampa en el documento junto con la fecha, la hora y tu correo (al que llegó este enlace). Es una firma electrónica con validez legal (Reglamento UE
          910/2014 eIDAS). No guardamos los datos del trazo, solo la imagen.
        </p>
        <ErrorNote error={actionError} />
        <Button variant="primary" size="lg" block loading={busy} disabled={sigEmpty} onClick={sign} icon={<PenLine aria-hidden className="size-5" />}>
          Firmar y revisar el documento
        </Button>
      </Section>
    </Shell>
  );
}

/** Consentimiento del propio menor: mensajería (pág. 4), imágenes y protección de datos (pág. 5). */
function ConsentimientoMenor({
  a,
  setA,
  errors,
  responsable,
}: {
  a: AutorizacionesMenor;
  setA: (fn: (a: AutorizacionesMenor) => AutorizacionesMenor) => void;
  errors: Errores;
  responsable: PublicInfo['responsable'];
}) {
  return (
    <>
      <Section title="Grupos de mensajería" description="WhatsApp, Telegram u otras apps: grupos de trabajo, canales y listas de difusión de la Delegación.">
        <LegalText summary="Leer la información completa">
          {MENSAJERIA.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </LegalText>
        <ChoiceGroup
          id="f-mensajeria"
          label={<Label required>Tu decisión</Label>}
          value={a.mensajeria}
          onChange={(v) => setA((x) => ({ ...x, mensajeria: v }))}
          options={[
            { value: 'si', label: 'Sí consiento', description: 'Consiento expresamente el tratamiento de mis datos en estos grupos.' },
            { value: 'no', label: 'No consiento', description: 'No quiero que me incluyáis.' },
          ]}
          error={errors['mensajeria']}
        />
      </Section>
      <Section title="Imágenes y protección de datos">
        <ChoiceGroup
          id="f-imagenes"
          label={<Label required>Fotos y vídeos durante las actividades</Label>}
          value={a.imagenes}
          onChange={(v) => setA((x) => ({ ...x, imagenes: v }))}
          options={[
            { value: 'si', label: 'Sí autorizo', description: IMAGENES_SI.replace(/^Sí autorizo /, 'La ') },
            { value: 'no', label: 'No autorizo', description: IMAGENES_NO.replace(/^No autorizo /, 'La ') },
          ]}
          error={errors['imagenes']}
        />
        <div className="rounded-xl bg-surface-2 p-3.5 text-caption leading-relaxed text-fg-2">
          <p>
            <strong>Responsable:</strong> {responsable.nombre} (CIF {responsable.cif}). <strong>Finalidad:</strong> gestión de los socios, coordinación y comunicaciones.{' '}
            <strong>Legitimación:</strong> tu consentimiento (art. 6.1.a RGPD; a partir de 14 años, art. 7 LOPDGDD). <strong>Derechos:</strong> acceso, rectificación,
            supresión, limitación, oposición y portabilidad en {responsable.email}. Puedes reclamar ante la AEPD (www.aepd.es).
          </p>
        </div>
        <LegalText summary="Leer la información completa">
          {TRATAMIENTO.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </LegalText>
        <CheckCard id="f-informado" checked={a.informado} onChange={(v) => setA((x) => ({ ...x, informado: v }))} error={errors['informado']} required>
          He sido informado/a y autorizo expresamente el tratamiento de mis datos.
        </CheckCard>
      </Section>
    </>
  );
}

/** Lo que firmó el primer tutor (solo lectura). */
function ResumenInscripcion({ data, parametros }: { data: Inscripcion; parametros: Parametros }) {
  const m = data.menor;
  const rama = parametros.ramas.find((r) => r.id === m.rama)?.nombre ?? m.rama;
  const tutores = data.tutores.filter((t) => t.presente);
  const fila = (k: string, v: string) =>
    v ? (
      <div className="flex gap-2">
        <dt className="w-36 shrink-0 text-fg-3">{k}</dt>
        <dd className="min-w-0 break-words">{v}</dd>
      </div>
    ) : null;
  return (
    <Section title="Datos de la inscripción" description="Los ha rellenado quien firmó primero. Si algo no es correcto, avisa al grupo antes de firmar.">
      <dl className="flex flex-col gap-1 text-ui">
        {fila('Menor', `${m.nombre} ${m.apellidos}`)}
        {fila('Nacimiento', fmtDate(m.fechaNacimiento))}
        {fila('Rama', rama)}
        {fila('Domicilio', [m.direccion, m.cp, m.localidad, m.provincia].filter(Boolean).join(', '))}
        {tutores.map((t, i) => (
          <Fragment key={i}>{fila(i === 0 ? 'Familia' : '', `${t.nombre} ${t.apellidos}${t.email ? ` · ${t.email}` : ''}`)}</Fragment>
        ))}
        {fila('Enfermedades', data.salud.enfermedades)}
        {fila('Alergias', data.salud.alergias)}
      </dl>
    </Section>
  );
}
