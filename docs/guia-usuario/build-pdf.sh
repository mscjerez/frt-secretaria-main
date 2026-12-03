#!/usr/bin/env bash
# Genera las dos guías en PDF (necesita Google Chrome o Chromium):
#  - guia-inscripcion.html → public/guia-de-usuario.pdf (pública: enlace «Guía de uso» del formulario).
#  - guia-grupos.html      → ../ms-secretaria-api/assets/guia-grupos.pdf (solo con sesión, desde el panel:
#                            la sirve la API en /api/guia-grupos; no se publica en la web).
# Las capturas de capturas/ se hicieron con la web en local y datos ficticios.
set -euo pipefail
cd "$(dirname "$0")"
CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser)}"
API_ASSETS="../../../ms-secretaria-api/assets"
pdf() { "$CHROME" --headless=new --no-pdf-header-footer --print-to-pdf="$2" "file://$PWD/$1" 2>/dev/null; }
pdf guia-inscripcion.html ../../public/guia-de-usuario.pdf
pdf guia-grupos.html "$API_ASSETS/guia-grupos.pdf"
echo "OK: public/guia-de-usuario.pdf y ms-secretaria-api/assets/guia-grupos.pdf"
