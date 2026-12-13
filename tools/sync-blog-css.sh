#!/usr/bin/env bash
# Atualiza js/blog-css.js (CSS do preview sem a pasta do blog conectada) a partir do style.css do blog.
# Uso: tools/sync-blog-css.sh [caminho do repositório do blog]   (padrão: ../t1lt45.github.io)
set -euo pipefail
cd "$(dirname "$0")/.."
blog="${1:-../t1lt45.github.io}"
{
    echo '/* Cópia de t1lt45.github.io/assets/css/style.css para o preview quando a pasta do blog não está conectada.'
    echo '   Com a pasta conectada, o preview usa o style.css do próprio blog. Gerado por: tools/sync-blog-css.sh */'
    printf 'window.WS = window.WS || {};\nwindow.WS.BLOG_CSS = %s;\n' "$(jq -Rs . < "$blog/assets/css/style.css")"
} > js/blog-css.js
echo "js/blog-css.js atualizado a partir de $blog/assets/css/style.css"
