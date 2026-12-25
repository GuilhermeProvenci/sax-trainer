#!/usr/bin/env bash
# Publica o site no GitHub Pages: copia só o que a página usa (do último commit) para o
# repositório público, sem o histórico deste. uso: bash tools/publicar.sh "o que mudou"
set -euo pipefail
OWNER=GuilhermeProvenci
REPO=sax
HERE="$(cd "$(dirname "$0")/.." && pwd -W 2>/dev/null || pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
FILES=(index.html .nojekyll src assets/fonts assets/som assets/acervo.json assets/sax-mechanism.glb
  assets/braco-direito.glb assets/braco-esquerdo.glb assets/finger-rest.json assets/key-parts.json)

git clone -q "https://github.com/$OWNER/$REPO.git" "$WORK/site"
cd "$WORK/site"
git config core.autocrlf false
git rm -rqf --ignore-unmatch . >/dev/null
git -c safe.directory="$HERE" -C "$HERE" archive HEAD "${FILES[@]}" | tar x
cp "$HERE/tools/publicar-leia-me.md" README.md

# nada particular vai para o ar
if grep -rIlE "@gmail|Jazz Police|End of the World" . --exclude-dir=.git; then echo "Achei algo particular nos arquivos acima. Não publiquei."; exit 1; fi

git add -A
if git diff --cached --quiet; then echo "Nada mudou."; exit 0; fi
git commit -q -m "${1:-Atualiza o site}"
git push -q origin HEAD:main
echo "Publicado: https://${OWNER,,}.github.io/$REPO/"
