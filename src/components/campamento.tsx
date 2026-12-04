/**
 * Piezas comunes de las solicitudes de campamento: estado, lista de documentos y visor.
 * Lo usan el grupo, los gestores y la página de firma del delegado/a.
 */
import { useEffect, useState } from 'react';
import { Download, ExternalLink, Eye, FileText, Image as ImageIcon } from 'lucide-react';
import { TIPOS_CAMPAMENTO } from '../../shared/validation.ts';
import { ApiError, apiUrl, type CampamentoFila, type DocCampamento } from '../lib/api';
import { downloadBytes, fmtDate, fmtSize } from '../lib/format';
import { PdfViewer } from './PdfViewer';
import { Badge, Button, Dialog, ErrorNote, Spinner } from './ui';

/** «del 1 al 14 de agosto de 2026» (corto: «1–14 ago 2026»). */
export function fechasCampamento(desde: string, hasta: string) {
  const f = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', o);
  if (!desde || !hasta) return '';
  if (desde === hasta) return f(desde, { day: 'numeric', month: 'short', year: 'numeric' });
  const mismoMes = desde.slice(0, 7) === hasta.slice(0, 7);
  return mismoMes
    ? `${Number(desde.slice(8))}–${f(hasta, { day: 'numeric', month: 'short', year: 'numeric' })}`
    : `${f(desde, { day: 'numeric', month: 'short' })} – ${f(hasta, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export const tipoCampamento = (c: Pick<CampamentoFila, 'tipo'>) => TIPOS_CAMPAMENTO[c.tipo] ?? c.tipo;
/** Dentro de una frase: «campamento de verano», «de Navidad», «de Semana Santa». */
export const tipoEnFrase = (c: Pick<CampamentoFila, 'tipo'>) => (c.tipo === 'verano' ? 'verano' : tipoCampamento(c));

export const NOMBRE_AREA = { secretaria: 'Secretaría', animacion: 'Animación pedagógica', delegado: 'El delegado/a' } as const;
/** Número de OK de la revisión (secretaría y animación pedagógica). */
export const oksRevision = (c: CampamentoFila) => Number(Boolean(c.revision?.secretaria)) + Number(Boolean(c.revision?.animacion));

/** Estado para los paneles: en qué paso está la solicitud. */
export function EstadoCampamento({ c }: { c: CampamentoFila }) {
  if (c.estado === 'firmada') return <Badge tone="yes">Firmada</Badge>;
  if (c.devuelta) return <Badge tone="warn">Devuelta</Badge>;
  if (c.fase === 'firma_responsable')
    return c.responsable?.caducado || (c.responsable && c.responsable.correo !== 'enviado') ? <Badge tone="no">Firma del responsable · enlace sin llegar o caducado</Badge> : <Badge tone="warn">Falta la firma del responsable</Badge>;
  if (c.fase === 'revision') return <Badge tone="accent">En revisión · {oksRevision(c)}/2 OK</Badge>;
  if (c.enlace?.caducado) return <Badge tone="no">Delegado/a · enlace caducado</Badge>;
  return <Badge tone="accent">Pendiente de la firma del delegado/a</Badge>;
}

const ORDEN: DocCampamento['tipo'][] = ['permiso', 'solicitud', 'cuadro', 'tenencia', 'tenencia_responsable', 'autorizacion', 'autorizacion_responsable', 'programacion', 'adjunto'];

/** Documentos de una solicitud con botón para verlos (se leen de Drive a través de la API). */
export function DocumentosCampamento({ docs, base }: { docs: DocCampamento[]; base: string }) {
  const [abierto, setAbierto] = useState<DocCampamento | null>(null);
  const lista = [...docs].sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo) || a.id - b.id);
  if (!lista.length) return <p className="text-ui text-fg-3">No hay documentos.</p>;
  return (
    <>
      <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
        {lista.map((d) => (
          <li key={d.id} className="flex items-center gap-3 px-3 py-2.5">
            {d.mime === 'application/pdf' ? (
              <FileText aria-hidden className={d.tipo === 'permiso' ? 'size-5 shrink-0 text-yes-fg' : 'size-5 shrink-0 text-fg-3'} />
            ) : (
              <ImageIcon aria-hidden className="size-5 shrink-0 text-fg-3" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-ui font-medium">{d.nombre}</p>
              <p className="text-caption text-fg-3">
                {fmtSize(d.bytes)} · {fmtDate(d.creadoEn)}
              </p>
            </div>
            <Button size="sm" variant="secondary" icon={<Eye aria-hidden className="size-4" />} onClick={() => setAbierto(d)}>
              Ver
            </Button>
          </li>
        ))}
      </ul>
      {abierto && <VisorDocumento doc={abierto} url={`${base}/${abierto.id}`} onClose={() => setAbierto(null)} />}
    </>
  );
}

function VisorDocumento({ doc, url, onClose }: { doc: DocCampamento; url: string; onClose: () => void }) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [img, setImg] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let cancelado = false;
    let objUrl: string | null = null;
    (async () => {
      try {
        const res = await fetch(apiUrl(url), { credentials: 'include' });
        if (!res.ok) {
          const json = await res.json().catch(() => null);
          throw new ApiError(res.status, json?.error ?? 'No se ha podido abrir el documento.', json?.code ?? 'error');
        }
        const b = new Uint8Array(await res.arrayBuffer());
        if (cancelado) return;
        setBytes(b);
        if (doc.mime.startsWith('image/')) setImg((objUrl = URL.createObjectURL(new Blob([b], { type: doc.mime }))));
      } catch (e) {
        if (!cancelado) setError(e instanceof TypeError ? 'No hay conexión con el servidor.' : e);
      }
    })();
    return () => {
      cancelado = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [url, doc.mime]);


  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={doc.nombre}
      footer={
        <>
          {doc.driveLink && (
            <a
              href={doc.driveLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-ui font-medium text-fg-2 hover:bg-surface-2"
            >
              <ExternalLink aria-hidden className="size-4" /> Abrir en Drive
            </a>
          )}
          <Button variant="primary" disabled={!bytes} icon={<Download aria-hidden className="size-4" />} onClick={() => bytes && downloadBytes(bytes, doc.nombre, doc.mime)}>
            Descargar
          </Button>
        </>
      }
    >
      <ErrorNote error={error} />
      {!bytes && !error && <Spinner label="Cargando el documento…" />}
      {bytes && doc.mime === 'application/pdf' && <PdfViewer data={bytes} className="-mx-3 rounded-xl bg-surface-2" />}
      {img && <img src={img} alt={doc.nombre} className="mx-auto max-h-[70dvh] rounded-xl" />}
    </Dialog>
  );
}
