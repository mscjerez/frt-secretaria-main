import { useEffect, useMemo, useRef } from 'react';
import { FileText, Paperclip, Trash2, TriangleAlert } from 'lucide-react';
import {
  DIAS_ENLACE_FIRMA,
  EDAD_CONSENTIMIENTO_MENOR,
  edad,
  fechaReferencia,
  firmaMenor,
  hoyISO,
  provinciaDeCP,
  ramaFueraDeEdad,
  ramasPosibles,
  type Errores,
  type Inscripcion,
  type Tutor,
} from '../../../shared/validation.ts';
import type { PublicInfo } from '../../lib/api';
import { fmtSize } from '../../lib/format';
import { AUTORIZA_MEDICACION, AUTORIZA_URGENCIA, DECLARACION, IMAGENES_NO, IMAGENES_SI, MENSAJERIA, TRATAMIENTO } from '../../lib/legal';
import { ChoiceGroup, CheckCard, Grid, Label, LegalText, Section } from '../../components/form';
import { Button, Input, Select, Switch, Textarea } from '../../components/ui';
import { toast } from '../../components/Toast';

export interface StepProps {
  data: Inscripcion;
  update: (fn: (d: Inscripcion) => void) => void;
  errors: Errores;
  info: PublicInfo;
}

/** Props comunes de un campo de texto ligado a una ruta del formulario. */
function bind(p: StepProps, path: string, get: (d: Inscripcion) => string, set: (d: Inscripcion, v: string) => void) {
  return {
    id: `f-${path}`,
    value: get(p.data),
    error: p.errors[path],
    onChange: (e: { target: { value: string } }) => p.update((d) => set(d, e.target.value)),
  };
}

/* ------------------------------------------------------------------ Menor */

export function StepMenor(p: StepProps) {
  const { data, update, errors, info } = p;
  const m = data.menor;
  const params = info.parametros;
  const hoy = new Date();
  const edadHoy = m.fechaNacimiento ? edad(m.fechaNacimiento, hoy) : null;
  const edadRef = m.fechaNacimiento ? edad(m.fechaNacimiento, fechaReferencia(params, hoy)) : null;
  const posibles = useMemo(() => (m.fechaNacimiento ? ramasPosibles(m.fechaNacimiento, params) : []), [m.fechaNacimiento, params]);
  const fueraDeEdad = m.fechaNacimiento && m.rama ? ramaFueraDeEdad(m.fechaNacimiento, m.rama, params) : null;
  const dniObligatorio = edadHoy !== null && edadHoy >= params.edadDniObligatorio;
  // De 14 a 17 años firma su propio consentimiento (págs. 4 y 5): hace falta su correo.
  const firmaPropia = Boolean(m.fechaNacimiento) && firmaMenor(m.fechaNacimiento, hoy);

  // Si solo hay una rama posible y aún no se ha elegido, se marca sola.
  useEffect(() => {
    if (posibles.length === 1 && !m.rama) update((d) => void (d.menor.rama = posibles[0].id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posibles]);

  const f = (k: keyof typeof m) => bind(p, `menor.${k}`, (d) => d.menor[k], (d, v) => void (d.menor[k] = v));

  return (
    <div className="flex flex-col gap-4">
      <Section title="Datos del niño, niña o joven" description={`Se inscribe en ${info.group.name}${info.group.sede ? ` · ${info.group.sede}` : ''}.`}>
        <Grid>
          <Input label={<Label required>Nombre</Label>} autoComplete="off" {...f('nombre')} />
          <Input label={<Label required>Apellidos</Label>} autoComplete="off" {...f('apellidos')} />
        </Grid>
        <Grid>
          <Input
            label={<Label required>Fecha de nacimiento</Label>}
            type="date"
            max={hoyISO()}
            {...f('fechaNacimiento')}
            hint={edadHoy !== null && edadHoy >= 0 ? `Tiene ${edadHoy} años.` : undefined}
          />
          <ChoiceGroup
            id="f-menor.sexo"
            label={<Label required>Sexo</Label>}
            value={m.sexo}
            onChange={(v) => update((d) => void (d.menor.sexo = v))}
            options={params.sexos.map((s) => ({ value: s, label: s }))}
            error={errors['menor.sexo']}
          />
        </Grid>
        <ChoiceGroup
          id="f-menor.rama"
          label={<Label required>Rama</Label>}
          value={m.rama}
          onChange={(v) => update((d) => void (d.menor.rama = v))}
          columns={4}
          options={params.ramas
            .filter((r) => r.activa)
            .map((r) => ({
              value: r.id,
              label: r.nombre,
              description: `${r.edadMin} a ${r.edadMax} años`,
              highlight: posibles.some((x) => x.id === r.id) && posibles.length > 0,
            }))}
          error={errors['menor.rama']}
          hint={
            <>
              {edadRef !== null
                ? posibles.length
                  ? `Por edad${params.edadReferencia === 'fin_anio' ? ` (${edadRef} años a 31 de diciembre)` : ''} le corresponde: ${posibles.map((r) => r.nombre).join(' o ')}.`
                  : 'Por edad no le corresponde ninguna rama. Revisa la fecha de nacimiento.'
                : 'Primero indica la fecha de nacimiento.'}
              {fueraDeEdad && (
                <span id="f-menor.rama-aviso" role="status" className="mt-1.5 flex items-start gap-2 rounded-lg bg-warn-soft px-3 py-2 text-warn-fg">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {fueraDeEdad.rama.nombre} es de {fueraDeEdad.rama.edadMin} a {fueraDeEdad.rama.edadMax} años y tiene {fueraDeEdad.edad}. Puedes
                    inscribirle igualmente si lo habéis hablado con el grupo.
                  </span>
                </span>
              )}
            </>
          }
        />
        <Input
          label={<Label required={dniObligatorio} optional={!dniObligatorio}>DNI / NIE</Label>}
          autoCapitalize="characters"
          autoComplete="off"
          placeholder="12345678Z"
          hint={dniObligatorio ? `Obligatorio a partir de los ${params.edadDniObligatorio} años.` : `Obligatorio solo a partir de los ${params.edadDniObligatorio} años.`}
          {...f('dni')}
        />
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
                d.menor.cp = cp;
                const prov = provinciaDeCP(cp);
                if (prov) d.menor.provincia = prov;
              });
            }}
          />
          <Input label={<Label required>Localidad</Label>} autoComplete="address-level2" {...f('localidad')} />
          <Input label={<Label required>Provincia</Label>} autoComplete="address-level1" {...f('provincia')} />
        </Grid>
        <Grid>
          <Input label={<Label optional>Teléfono fijo</Label>} type="tel" inputMode="tel" autoComplete="off" {...f('telefonoFijo')} />
          <Input label={<Label optional>Móvil del menor</Label>} type="tel" inputMode="tel" autoComplete="off" {...f('movil')} />
        </Grid>
        <Grid>
          <Input
            label={<Label required={firmaPropia} optional={!firmaPropia}>Correo del menor</Label>}
            type="email"
            inputMode="email"
            autoComplete="off"
            hint={
              firmaPropia
                ? `Con ${EDAD_CONSENTIMIENTO_MENOR} años o más firma su propio consentimiento: al terminar le enviaremos un enlace de firma (válido ${DIAS_ENLACE_FIRMA} días) y una copia.`
                : undefined
            }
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

/* ---------------------------------------------------------------- Familia */

const TITULOS = ['Padre o tutor', 'Madre o tutora'] as const;

function TutorCard({ p, idx }: { p: StepProps; idx: 0 | 1 }) {
  const { data, update, errors } = p;
  const t = data.tutores[idx];
  const firma = data.firmante === idx;
  // Con custodia compartida el otro tutor también firma, con un enlace que le llega por correo.
  const firmaAparte = !firma && data.custodiaCompartida;
  const f = (k: keyof Tutor) =>
    bind(p, `tutores.${idx}.${k}`, (d) => String(d.tutores[idx][k] ?? ''), (d, v) => void ((d.tutores[idx] as unknown as Record<string, string>)[k] = v));
  const other = data.tutores[idx === 0 ? 1 : 0];

  return (
    <Section
      title={TITULOS[idx]}
      description={
        firma
          ? 'Es quien firma: sus datos de contacto son obligatorios.'
          : firmaAparte
            ? `Custodia compartida: también firma. Le enviaremos un enlace de firma (válido ${DIAS_ENLACE_FIRMA} días) y una copia a su correo.`
            : undefined
      }
      aside={
        <Switch
          label={t.presente ? 'Incluido' : 'No incluido'}
          checked={t.presente}
          disabled={(t.presente && !other.presente) || (t.presente && data.custodiaCompartida)}
          onChange={(v) =>
            update((d) => {
              d.tutores[idx].presente = v;
              if (!v && d.firmante === idx) d.firmante = idx === 0 ? 1 : 0;
            })
          }
        />
      }
    >
      {!t.presente ? (
        <p className="text-ui text-fg-2">No se incluirán datos de {TITULOS[idx].toLowerCase()}. Puedes activarlo con el interruptor.</p>
      ) : (
        <>
          <Grid>
            <Input label={<Label required>Nombre</Label>} autoComplete={firma ? 'given-name' : 'off'} {...f('nombre')} />
            <Input label={<Label required>Apellidos</Label>} autoComplete={firma ? 'family-name' : 'off'} {...f('apellidos')} />
          </Grid>
          <Grid>
            <Input label={<Label required={firma || firmaAparte} optional={!firma && !firmaAparte}>DNI / NIE</Label>} autoCapitalize="characters" autoComplete="off" {...f('dni')} />
            <Input label={<Label required={firma} optional={!firma}>Fecha de nacimiento</Label>} type="date" max={hoyISO()} {...f('fechaNacimiento')} />
          </Grid>
          <Grid>
            <Input label={<Label required={firma} optional={!firma}>Móvil</Label>} type="tel" inputMode="tel" autoComplete={firma ? 'tel' : 'off'} {...f('movil')} />
            <Input label={<Label optional>Teléfono fijo</Label>} type="tel" inputMode="tel" autoComplete="off" {...f('telefonoFijo')} />
          </Grid>
          <Grid>
            <Input
              label={<Label required={firma || firmaAparte} optional={!firma && !firmaAparte}>Correo electrónico</Label>}
              type="email"
              inputMode="email"
              autoComplete={firma ? 'email' : 'off'}
              hint={firma ? 'Te enviaremos un código para verificarlo y la copia firmada.' : firmaAparte ? 'Aquí le llegará su enlace de firma.' : undefined}
              {...f('email')}
            />
            <Input label={<Label optional>Profesión</Label>} autoComplete="off" {...f('profesion')} />
          </Grid>
          <Switch
            label="Vive en el mismo domicilio que el menor"
            checked={t.mismaDireccion}
            onChange={(v) => update((d) => void (d.tutores[idx].mismaDireccion = v))}
          />
          {!t.mismaDireccion && (
            <>
              <Input label={<Label required>Dirección</Label>} {...f('direccion')} />
              <Grid cols={3}>
                <Input
                  label={<Label required>Código postal</Label>}
                  inputMode="numeric"
                  maxLength={5}
                  {...f('cp')}
                  onChange={(e) => {
                    const cp = e.target.value.replace(/\D/g, '').slice(0, 5);
                    update((d) => {
                      d.tutores[idx].cp = cp;
                      const prov = provinciaDeCP(cp);
                      if (prov) d.tutores[idx].provincia = prov;
                    });
                  }}
                />
                <Input label={<Label required>Localidad</Label>} {...f('localidad')} />
                <Input label={<Label required>Provincia</Label>} {...f('provincia')} />
              </Grid>
            </>
          )}
        </>
      )}
      {errors[`tutores.${idx}`] && <p className="text-caption font-medium text-no-fg">{errors[`tutores.${idx}`]}</p>}
    </Section>
  );
}

export function StepFamilia(p: StepProps) {
  const { data, update, errors } = p;
  const presentes = ([0, 1] as const).filter((i) => data.tutores[i].presente);
  return (
    <div className="flex flex-col gap-4">
      {errors['tutores'] && (
        <p id="f-tutores" role="alert" className="rounded-xl bg-no-soft px-3.5 py-2.5 text-ui text-no-fg">
          {errors['tutores']}
        </p>
      )}
      <Section
        title="¿Quién firma la inscripción?"
        description={
          data.custodiaCompartida
            ? 'Rellena la inscripción quien la firma primero. Al otro tutor le llegará después un enlace para firmarla también.'
            : 'Firma una sola persona. Al firmar declara haber informado al otro progenitor.'
        }
      >
        <ChoiceGroup
          id="f-firmante"
          label={<span className="sr-only">Quién firma</span>}
          value={String(data.firmante) as '0' | '1'}
          onChange={(v) => update((d) => void (d.firmante = v === '1' ? 1 : 0))}
          options={presentes.map((i) => ({
            value: String(i) as '0' | '1',
            label: TITULOS[i],
            description: [data.tutores[i].nombre, data.tutores[i].apellidos].filter(Boolean).join(' ') || undefined,
          }))}
          error={errors['firmante']}
        />
        <div id="f-custodiaCompartida">
          <Switch
            label="Custodia compartida: firman los dos tutores"
            checked={data.custodiaCompartida}
            onChange={(v) =>
              update((d) => {
                d.custodiaCompartida = v;
                if (v) d.tutores.forEach((t) => (t.presente = true));
              })
            }
          />
          {errors['custodiaCompartida'] && <p className="mt-1.5 text-caption font-medium text-no-fg">{errors['custodiaCompartida']}</p>}
        </div>
      </Section>
      <TutorCard p={p} idx={0} />
      <TutorCard p={p} idx={1} />
    </div>
  );
}

/* ------------------------------------------------------------------ Salud */

export const MAX_FILES = 3;
export const MAX_FILE_MB = 10;
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/heic,image/heif,image/webp';

export function StepSalud(p: StepProps & { files: File[]; setFiles: (f: File[]) => void }) {
  const { info, files, setFiles } = p;
  const inputRef = useRef<HTMLInputElement>(null);
  const f = (k: keyof Inscripcion['salud']) => bind(p, `salud.${k}`, (d) => d.salud[k], (d, v) => void (d.salud[k] = v));
  const area = (k: keyof Inscripcion['salud'], label: string, placeholder?: string) => (
    <Textarea label={<Label optional>{label}</Label>} rows={3} maxLength={1000} placeholder={placeholder ?? 'Si no hay nada que indicar, déjalo en blanco.'} {...f(k)} />
  );

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const file of Array.from(list)) {
      if (next.length >= MAX_FILES) {
        toast(`Como máximo ${MAX_FILES} documentos.`, 'error');
        break;
      }
      if (file.size > MAX_FILE_MB * 1024 * 1024) {
        toast(`«${file.name}» ocupa más de ${MAX_FILE_MB} MB.`, 'error');
        continue;
      }
      if (!ACCEPT.split(',').includes(file.type)) {
        toast(`«${file.name}» no es un PDF ni una imagen.`, 'error');
        continue;
      }
      next.push(file);
    }
    setFiles(next);
  };

  return (
    <div className="flex flex-col gap-4">
      <Section title="Datos sanitarios" description="Nos ayudan a cuidar mejor de vuestro hijo o hija durante las actividades. Se tratan con confidencialidad.">
        <Grid>
          <Input label={<Label optional>Peso (kg)</Label>} inputMode="decimal" placeholder="32" {...f('peso')} />
          <Select label={<Label optional>Grupo sanguíneo</Label>} {...f('grupoSanguineo')}>
            <option value="">Sin indicar</option>
            {info.parametros.gruposSanguineos.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>
        </Grid>
        {area('enfermedades', 'Enfermedades y tratamiento que sigue')}
        {area('alergias', 'Alergias (alimentos, medicamentos, ambientales…)')}
        {area('problemasLeves', 'Problemas leves comunes y su tratamiento', 'Dolores de cabeza, resfriados, esguinces… y qué toma en esos casos.')}
        {area('atencionEspecial', '¿Requiere alguna atención especial?', 'Por la noche, por carácter…')}
        {area('observaciones', 'Otras observaciones')}
      </Section>

      <Section
        title="Documentos adjuntos"
        description="Si quieres, adjunta un informe médico, instrucciones de tratamiento o autorizaciones. Se guardan junto a la inscripción en la unidad del grupo."
      >
        {files.length > 0 && (
          <ul className="flex flex-col gap-2">
            {files.map((file, i) => (
              <li key={`${file.name}-${i}`} className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
                <FileText aria-hidden className="size-5 shrink-0 text-accent-fg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ui font-medium">{file.name}</span>
                  <span className="text-caption text-fg-3">{fmtSize(file.size)}</span>
                </span>
                <Button size="sm" variant="ghost" icon={<Trash2 aria-hidden className="size-4" />} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                  Quitar
                </Button>
              </li>
            ))}
          </ul>
        )}
        <input ref={inputRef} type="file" accept={ACCEPT} multiple className="sr-only" onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
        <div>
          <Button icon={<Paperclip aria-hidden className="size-4" />} disabled={files.length >= MAX_FILES} onClick={() => inputRef.current?.click()}>
            Adjuntar documento
          </Button>
          <p className="mt-2 text-caption text-fg-3">
            PDF o foto, hasta {MAX_FILE_MB} MB cada uno y {MAX_FILES} como máximo.
          </p>
        </div>
      </Section>
    </div>
  );
}

/* --------------------------------------------------------- Autorizaciones */

export function StepAutorizaciones(p: StepProps) {
  const { data, update, errors, info } = p;
  const a = data.autorizaciones;
  const nombre = data.menor.nombre || 'el menor';
  const siNo = (k: 'mensajeriaAdulto' | 'mensajeriaMenor', si: string, no: string) => (
    <ChoiceGroup
      id={`f-autorizaciones.${k}`}
      label={<Label required>Tu decisión</Label>}
      value={a[k]}
      onChange={(v) => update((d) => void (d.autorizaciones[k] = v))}
      options={[
        { value: 'si', label: 'Sí consiento', description: si },
        { value: 'no', label: 'No consiento', description: no },
      ]}
      error={errors[`autorizaciones.${k}`]}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <Section title="Declaración y autorizaciones médicas">
        <CheckCard
          id="f-autorizaciones.declaracion"
          checked={a.declaracion}
          onChange={(v) => update((d) => void (d.autorizaciones.declaracion = v))}
          error={errors['autorizaciones.declaracion']}
          required
        >
          <strong className="font-semibold">Acepto la declaración: </strong>
          {DECLARACION}
        </CheckCard>
        <p className="text-ui font-medium">Autorizo (marca las que quieras autorizar):</p>
        <CheckCard checked={a.urgenciaMedica} onChange={(v) => update((d) => void (d.autorizaciones.urgenciaMedica = v))}>
          {AUTORIZA_URGENCIA}
        </CheckCard>
        <CheckCard checked={a.medicacion} onChange={(v) => update((d) => void (d.autorizaciones.medicacion = v))}>
          {AUTORIZA_MEDICACION}
        </CheckCard>
      </Section>

      <Section title="Grupos de mensajería (para ti)" description="WhatsApp, Telegram u otras apps: grupos de trabajo, canales y listas de difusión de la Delegación.">
        <LegalText summary="Leer la información completa">
          {MENSAJERIA.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </LegalText>
        {siNo('mensajeriaAdulto', 'Me podéis incluir en grupos y listas de difusión.', 'No quiero que me incluyáis.')}
      </Section>

      <Section title={`Grupos de mensajería (para ${nombre})`} description="El mismo tratamiento, para los datos de tu hijo, hija o menor a tu cargo.">
        <LegalText summary="Leer la información completa">
          {MENSAJERIA.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </LegalText>
        {siNo('mensajeriaMenor', 'Consiento el tratamiento de sus datos en estos grupos.', 'No consiento.')}
      </Section>

      <Section title="Imágenes y protección de datos">
        <ChoiceGroup
          id="f-autorizaciones.imagenes"
          label={<Label required>Fotos y vídeos durante las actividades</Label>}
          value={a.imagenes}
          onChange={(v) => update((d) => void (d.autorizaciones.imagenes = v))}
          options={[
            { value: 'si', label: 'Sí autorizo', description: IMAGENES_SI.replace(/^Sí autorizo /, 'La ') },
            { value: 'no', label: 'No autorizo', description: IMAGENES_NO.replace(/^No autorizo /, 'La ') },
          ]}
          error={errors['autorizaciones.imagenes']}
        />
        <div className="rounded-xl bg-surface-2 p-3.5 text-caption leading-relaxed text-fg-2">
          <p className="mb-1 font-semibold text-fg">Información básica sobre protección de datos</p>
          <p>
            <strong>Responsable:</strong> {info.responsable.nombre} (CIF {info.responsable.cif}). <strong>Finalidad:</strong> gestión de los socios, coordinación y
            comunicaciones. <strong>Legitimación:</strong> tu consentimiento (art. 6.1.a RGPD) y, para los datos de salud, tu consentimiento explícito (art. 9.2.a).{' '}
            <strong>Destinatarios:</strong> no se ceden a terceros salvo obligación legal. <strong>Derechos:</strong> acceso, rectificación, supresión, limitación,
            oposición y portabilidad en {info.responsable.email}. Puedes reclamar ante la AEPD (www.aepd.es).
          </p>
        </div>
        <LegalText summary="Leer la información completa">
          {TRATAMIENTO.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </LegalText>
        <CheckCard
          id="f-autorizaciones.informado"
          checked={a.informado}
          onChange={(v) => update((d) => void (d.autorizaciones.informado = v))}
          error={errors['autorizaciones.informado']}
          required
        >
          He sido informado/a y autorizo expresamente el tratamiento de los datos, incluidos los de salud del menor.
        </CheckCard>
      </Section>
    </div>
  );
}

