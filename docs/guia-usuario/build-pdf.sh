#!/usr/bin/env bash
# Genera «Guia de usuario.pdf» a partir de guia.html (necesita Google Chrome o Chromium).
# Las capturas de capturas/ se hicieron con la web en local y datos ficticios.
set -euo pipefail
cd "$(dirname "$0")"
CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser)}"
"$CHROME" --headless=new --no-pdf-header-footer --print-to-pdf="Guia de usuario.pdf" "file://$PWD/guia.html"
cp "Guia de usuario.pdf" ../../public/guia-de-usuario.pdf
echo "OK: docs/guia-usuario/Guia de usuario.pdf y public/guia-de-usuario.pdf"
