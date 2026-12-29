#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
for f in c4-l1-context c4-l2-containers; do
  dot -Tsvg "$f.dot" -o "$f.svg"
  dot -Tpdf "$f.dot" -o "$f.pdf"
  dot -Gdpi=150 -Tpng "$f.dot" -o "$f.png"
done
python draw-l3.py
inkscape c4-l3-components.svg --export-filename=c4-l3-components.pdf
inkscape c4-l3-components.svg --export-filename=c4-l3-components.png --export-width=2400
pdfunite c4-l1-context.pdf c4-l2-containers.pdf c4-l3-components.pdf C4-NIGHT-SHIFT-P2.5.pdf
pdfinfo C4-NIGHT-SHIFT-P2.5.pdf | grep -E 'Pages:|Page size'
