/**
 * Inscripción de menores en papel: el grupo sube una foto de cada página de la plantilla y la
 * plataforma monta el PDF, lo guarda en Drive (carpeta de la persona) y manda copia al grupo.
 */
import { useEffect, useRef, useState } from 'react';
import { CircleCheck, Download, ExternalLink, ImagePlus, Images, RotateCw, Trash2, Upload } from 'lucide-react';
import {
  PAPEL,
  hoyISO,
  inscripcionPapelVacia,
  validarInscripcionPapel,
  type Errores,
  type InscripcionPapel,
  type Parametros,
  type Rama,
} from '../../../shared/validation.ts';
import { ApiError, apiUrl, base64ToBytes } from '../../lib/api';
import { aJpeg, comprimirTodas, leerImagen, type Giro } from '../../lib/imagen';
import { downloadBytes } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useSession } from '../../lib/session';
import { CheckCard, Grid, Label, Section } from '../../components/form';
import { Button, Card, ErrorNote, IconButton, Input, PageHeader, Select, Spinner } from '../../components/ui';
import { toast } from '../../components/Toast';
import { useGroupSelection } from './useGroupSelection';

const PAGINAS = [
  'Datos personales del menor y de la familia',
  'Salud, declaración y autorizaciones médicas',
  'Mensajería instantánea (tutores)',
  'Mensajería instantánea (menor)',
  'Protección de datos, imágenes y firmas',
];

interface Foto {
  file: File;
  img: ImageBitmap;
  giro: Giro;
  /** Miniatura (sin girar: el giro se aplica con CSS). */
  thumb: string;
}
interface Done {
  docId: string;
  finalHash: string;
  filename: string;
  driveLink: string | null;
  mail: { group: string };
  pdf: Uint8Array;
}

async function nuevaFoto(file: File): Promise<Foto> {
  const img = await leerImagen(file);
  const thumb = URL.createObjectURL(await aJpeg(img, 0, 480, 0.7));
  return { file, img, giro: 0, thumb };
}
const liberar = (f: Foto | null) => f && (URL.revokeObjectURL(f.thumb), f.img.close());

export default function PaperPage() {
  const { user } = useSession();
  const sel = useGroupSelection();
  return (
    <>
      <PageHeader
        title="Inscripción en papel"
        subtitle="Para inscripciones de menores rellenadas y firmadas a mano. Haz una foto de cada página: la plataforma monta el PDF y lo guarda en la carpeta del menor, como las inscripciones online."
        actions={
          user?.role === 'admin' && sel.groups.length > 1 ? (
            <div className="w-full sm:w-72">
              <Select label={<span className="sr-only">Grupo</span>} value={sel.groupId ?? ''} onChange={(e) => sel.select(Number(e.target.value))}>
                {sel.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : undefined
        }
      />
      {sel.groupId ? <PaperForm key={sel.groupId} groupId={sel.groupId} /> : sel.loading ? <Spinner /> : null}
    </>
  );
}

function PaperForm({ groupId }: { groupId: number }) {
  const { data: info, error: loadError } = useApi<{ ramas: Rama[]; ronda: string }>(`/api/groups/${groupId}/papel`);
  const [data, setData] = useState<InscripcionPapel>(inscripcionPapelVacia());
  const [paginas, setPaginas] = useState<(Foto | null)[]>(() => Array(PAPEL.paginas).fill(null));
  const [anexos, setAnexos] = useState<Foto[]>([]);
  const [errors, setErrors] = useState<Errores>({});
  const [estado, setEstado] = useState<'' | 'preparando' | 'subiendo'>('');
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<Done | null>(null);
  const varias = useRef<HTMLInputElement>(null);

  // Libera las miniaturas al salir.
  const fotosRef = useRef({ paginas, anexos });
  fotosRef.current = { paginas, anexos };
  useEffect(() => () => [...fotosRef.current.paginas, ...fotosRef.current.anexos].forEach(liberar), []);

  if (loadError) return <ErrorNote error={loadError} />;
  if (!info) return <Spinner />;

  const set = <K extends keyof InscripcionPapel>(k: K, v: InscripcionPapel[K]) => setData((d) => ({ ...d, [k]: v }));
  const faltan = paginas.map((p, i) => (p ? null : i + 1)).filter(Boolean) as number[];

  const cargar = async (files: File[], destino: (fotos: Foto[]) => void) => {
    const fotos: Foto[] = [];
    for (const f of files) {
      try {
        fotos.push(await nuevaFoto(f));
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e), 'error');
      }
    }
    if (fotos.length) destino(fotos);
  };

  /** Varias fotos a la vez: rellenan los huecos libres en orden. */
  const elegirVarias = (files: File[]) =>
    cargar(files, (fotos) =>
      setPaginas((ps) => {
        const next = [...ps];
        for (const f of fotos) {
          const i = next.indexOf(null);
          if (i < 0) {
            liberar(f);
            continue;
          }
          next[i] = f;
        }
        if (fotos.length > ps.filter((p) => !p).length) toast('Sobraban fotos: solo hay 5 páginas. Las demás añádelas como anexo.', 'error');
        return next;
      }),
    );

  const setPagina = (i: number, f: Foto | null) =>
    setPaginas((ps) => {
      if (ps[i] && ps[i] !== f) liberar(ps[i]);
      const next = [...ps];
      next[i] = f;
      return next;
    });
  const girar = (f: Foto): Foto => ({ ...f, giro: (((f.giro + 90) % 360) as Giro) });

  const enviar = async () => {
    const e = validarInscripcionPapel(data, { ramas: info.ramas } as Parametros);
    if (faltan.length) e['paginas'] = `Falta la foto de la página ${faltan.join(', ')}.`;
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(`p-${Object.keys(e)[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('Revisa los campos marcados.', 'error');
      return;
    }
    setError(null);
    try {
      setEstado('preparando');
      const fotos = [...(paginas as Foto[]), ...anexos];
      const blobs = await comprimirTodas(fotos, PAPEL.maxTotalMB * 1024 * 1024 * 0.97, PAPEL.maxFotoMB * 1024 * 1024);
      const form = new FormData();
      form.append('payload', JSON.stringify(data));
      blobs.forEach((b, i) => form.append(i < PAPEL.paginas ? 'pagina' : 'anexo', b, `${i + 1}.jpg`));
      setEstado('subiendo');
      const res = await fetch(apiUrl(`/api/groups/${groupId}/papel`), { method: 'POST', credentials: 'include', body: form });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new ApiError(res.status, json?.error ?? 'Algo ha fallado. Inténtalo de nuevo.', json?.code ?? 'error', json);
      setDone({ ...json, pdf: base64ToBytes(json.pdf) });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'validation' && err.data?.errors) setErrors(err.data.errors as Errores);
      setError(err instanceof TypeError ? 'No hay conexión con el servidor. Comprueba la red e inténtalo de nuevo.' : err);
    } finally {
      setEstado('');
    }
  };

  const otra = () => {
    [...paginas, ...anexos].forEach(liberar);
    setPaginas(Array(PAPEL.paginas).fill(null));
    setAnexos([]);
    setData(inscripcionPapelVacia());
    setErrors({});
    setDone(null);
  };

  if (done) {
    return (
      <Card className="flex flex-col items-center gap-4 p-6 text-center sm:p-10">
        <CircleCheck aria-hidden className="size-14 text-yes" />
        <h2 className="text-heading font-bold">Inscripción guardada</h2>
        <p className="max-w-md text-body text-fg-2">
          El PDF está en la carpeta del menor en la unidad del grupo.{' '}
          {done.mail.group === 'enviado' ? 'Os hemos enviado una copia al correo del grupo.' : 'No se ha podido enviar la copia al correo del grupo: descárgala si la necesitas.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="primary" icon={<Download aria-hidden className="size-4" />} onClick={() => downloadBytes(done.pdf, done.filename)}>
            Descargar PDF
          </Button>
          {done.driveLink && (
            <a href={done.driveLink} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-ui font-medium text-fg-2 hover:bg-surface-2">
              <ExternalLink aria-hidden className="size-4" /> Abrir en Drive
            </a>
          )}
        </div>
        <p className="w-full max-w-md break-all rounded-xl bg-surface-2 p-3 text-start text-caption text-fg-2">
          <strong>Identificador:</strong> {done.docId}
          <br />
          <strong>Huella SHA-256:</strong> <span className="font-mono">{done.finalHash}</span>
        </p>
        <Button variant="ghost" onClick={otra}>
          Subir otra inscripción
        </Button>
      </Card>
    );
  }

  const ocupado = estado !== '';
  return (
    <div className="flex flex-col gap-4">
      <Section title="Menor" description="Solo para la carpeta y el nombre del archivo. El resto de datos están en el papel.">
        <Grid>
          <Input id="p-nombre" label={<Label required>Nombre</Label>} autoComplete="off" value={data.nombre} error={errors['nombre']} onChange={(e) => set('nombre', e.target.value)} />
          <Input
            id="p-apellidos"
            label={<Label required>Apellidos</Label>}
            autoComplete="off"
            value={data.apellidos}
            error={errors['apellidos']}
            onChange={(e) => set('apellidos', e.target.value)}
          />
        </Grid>
        <Grid>
          <Select id="p-rama" label={<Label required>Rama</Label>} value={data.rama} error={errors['rama']} onChange={(e) => set('rama', e.target.value)}>
            <option value="">Elige la rama</option>
            {info.ramas.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre} ({r.edadMin} a {r.edadMax} años)
              </option>
            ))}
          </Select>
          <Input
            id="p-fechaFirma"
            type="date"
            max={hoyISO()}
            label={<Label required>Fecha de la firma</Label>}
            hint="La que pone en el papel."
            value={data.fechaFirma}
            error={errors['fechaFirma']}
            onChange={(e) => set('fechaFirma', e.target.value)}
          />
        </Grid>
      </Section>

      <Section
        title="Fotos de las 5 páginas"
        description="Una foto por página, con el papel entero, recto y bien iluminado. Si sale girada, usa el botón de girar."
        aside={
          <>
            <input ref={varias} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => (elegirVarias(Array.from(e.target.files ?? [])), (e.target.value = ''))} />
            <Button size="sm" icon={<Images aria-hidden className="size-4" />} disabled={!faltan.length || ocupado} onClick={() => varias.current?.click()}>
              Elegir varias
            </Button>
          </>
        }
      >
        <ul id="p-paginas" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {paginas.map((f, i) => (
            <FotoSlot
              key={i}
              titulo={`Página ${i + 1}`}
              detalle={PAGINAS[i]}
              foto={f}
              disabled={ocupado}
              falta={Boolean(errors['paginas']) && !f}
              onFiles={(files) => cargar(files.slice(0, 1), ([nueva]) => setPagina(i, nueva))}
              onGirar={() => f && setPaginas((ps) => ps.map((p, j) => (j === i && p ? girar(p) : p)))}
              onQuitar={() => setPagina(i, null)}
            />
          ))}
        </ul>
        {errors['paginas'] && <p className="text-caption font-medium text-no-fg">{errors['paginas']}</p>}
      </Section>

      <Section title="Anexos (opcional)" description={`Informes médicos u otros papeles que acompañan a la inscripción. Hasta ${PAPEL.maxAnexos} fotos.`}>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {anexos.map((f, i) => (
            <FotoSlot
              key={f.thumb}
              titulo={`Anexo ${i + 1}`}
              foto={f}
              disabled={ocupado}
              onGirar={() => setAnexos((as) => as.map((a, j) => (j === i ? girar(a) : a)))}
              onQuitar={() => setAnexos((as) => (liberar(as[i]), as.filter((_, j) => j !== i)))}
            />
          ))}
          {anexos.length < PAPEL.maxAnexos && (
            <FotoSlot
              titulo="Añadir anexo"
              foto={null}
              disabled={ocupado}
              onFiles={(files) => cargar(files.slice(0, PAPEL.maxAnexos - anexos.length), (fotos) => setAnexos((as) => [...as, ...fotos]))}
              multiple
            />
          )}
        </ul>
      </Section>

      <Section title="Confirmación">
        <CheckCard id="p-confirmado" checked={data.confirmado} onChange={(v) => set('confirmado', v)} error={errors['confirmado']} required>
          Confirmo que las fotos son del original en papel, completo, y que está firmado por el padre, la madre o el tutor/a y, cuando corresponde, también por el menor
          (14 años o más, págs. 4 y 5) y por el otro progenitor si tienen custodia compartida.
        </CheckCard>
        <ErrorNote error={error} />
        <Button variant="primary" size="lg" block loading={ocupado} onClick={enviar} icon={<Upload aria-hidden className="size-5" />}>
          {estado === 'preparando' ? 'Preparando las fotos…' : estado === 'subiendo' ? 'Subiendo y montando el PDF…' : 'Montar el PDF y guardarlo'}
        </Button>
        <p className="text-center text-caption text-fg-3">Las fotos no se guardan en la plataforma: solo el PDF, en la unidad del grupo.</p>
      </Section>
    </div>
  );
}

function FotoSlot({
  titulo,
  detalle,
  foto,
  disabled,
  falta,
  multiple,
  onFiles,
  onGirar,
  onQuitar,
}: {
  titulo: string;
  detalle?: string;
  foto: Foto | null;
  disabled?: boolean;
  falta?: boolean;
  multiple?: boolean;
  onFiles?: (files: File[]) => void;
  onGirar?: () => void;
  onQuitar?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const girada = foto && (foto.giro === 90 || foto.giro === 270);
  return (
    <li className="flex flex-col gap-1.5">
      <input ref={input} type="file" accept="image/*" multiple={multiple} className="sr-only" onChange={(e) => (onFiles?.(Array.from(e.target.files ?? [])), (e.target.value = ''))} />
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => input.current?.click()}
          aria-label={foto ? `${titulo}: cambiar la foto` : `${titulo}: elegir foto`}
          className={`flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-surface-2 text-fg-3 hover:border-accent hover:text-accent-fg disabled:opacity-60 ${
            falta ? 'border-no-fg' : foto ? 'border-transparent' : 'border-line'
          }`}
        >
          {foto ? (
            <img
              src={foto.thumb}
              alt=""
              className="max-h-full max-w-full object-contain transition-transform"
              style={{ transform: `rotate(${foto.giro}deg)${girada ? ' scale(0.75)' : ''}` }}
            />
          ) : (
            <span className="flex flex-col items-center gap-1 px-2 text-caption">
              <ImagePlus aria-hidden className="size-7" />
              Hacer foto o elegir
            </span>
          )}
        </button>
        {foto && (
          <div className="absolute end-1.5 top-1.5 flex gap-1">
            <IconButton label={`Girar ${titulo.toLowerCase()}`} onClick={onGirar} disabled={disabled} className="size-9 bg-surface/90 shadow-sm">
              <RotateCw aria-hidden className="size-4" />
            </IconButton>
            <IconButton label={`Quitar ${titulo.toLowerCase()}`} onClick={onQuitar} disabled={disabled} className="size-9 bg-surface/90 shadow-sm">
              <Trash2 aria-hidden className="size-4" />
            </IconButton>
          </div>
        )}
      </div>
      <div>
        <p className="text-ui font-medium">{titulo}</p>
        {detalle && <p className="text-caption leading-snug text-fg-3">{detalle}</p>}
      </div>
    </li>
  );
}
