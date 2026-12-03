import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiUrl } from '../../lib/api';
import { downloadBytes } from '../../lib/format';
import { PdfViewer } from '../../components/PdfViewer';
import { Button, ErrorNote, PageHeader, Spinner } from '../../components/ui';

/** Guía del panel para los grupos. La sirve la API solo con sesión: no está publicada en la web. */
export default function GuidePage() {
  const [pdf, setPdf] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(apiUrl('/api/guia-grupos'), { credentials: 'include' })
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'No se ha podido cargar la guía.');
        setPdf(new Uint8Array(await r.arrayBuffer()));
      })
      .catch((e) => setError(e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'No hay conexión con el servidor.'));
  }, []);

  return (
    <>
      <PageHeader
        title="Guía para grupos"
        subtitle="Cómo usar el panel: enlaces, inscripciones recibidas y firmas pendientes. Es de uso interno: no la compartas con las familias (ellas tienen su propia guía en el formulario)."
        actions={
          pdf ? (
            <Button icon={<Download aria-hidden className="size-4" />} onClick={() => downloadBytes(pdf, 'Guía para grupos scout.pdf')}>
              Descargar PDF
            </Button>
          ) : undefined
        }
      />
      {error ? <ErrorNote error={error} /> : pdf ? <PdfViewer data={pdf} /> : <Spinner label="Cargando la guía…" />}
    </>
  );
}
