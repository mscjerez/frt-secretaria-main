import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');

let loading: Promise<PdfJs> | null = null;

/**
 * Carga pdf.js y su worker una sola vez y los deja en memoria.
 *
 * Se llama al abrir el formulario: si mientras la familia lo rellena se publica una versión
 * nueva de la web, los archivos antiguos desaparecen del servidor, y cargarlos al llegar a la
 * vista previa fallaría (404). El worker se guarda como blob por el mismo motivo.
 */
export function loadPdfjs(): Promise<PdfJs> {
  loading ??= (async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    if (import.meta.env.DEV) {
      // En desarrollo Vite sirve el worker con una importación a «/@vite/client» que no se
      // puede resolver desde una URL blob: se usa la URL directa (no hay versiones que caduquen).
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      return pdfjs;
    }
    const res = await fetch(workerUrl);
    if (!res.ok) throw new Error(`No se pudo cargar el visor de PDF (${res.status}).`);
    const code = await res.blob();
    pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    return pdfjs;
  })().catch((e) => {
    loading = null; // se puede reintentar
    throw e;
  });
  return loading;
}

/** Un archivo de la web ya no existe en el servidor: se ha publicado una versión nueva. */
export const isStaleAssetError = (e: unknown) =>
  e instanceof Error && /dynamically imported module|Importing a module script failed|error loading dynamically|visor de PDF \(404\)/i.test(e.message);
