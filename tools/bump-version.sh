#!/bin/sh
# Stamp every module import and the page's script/style links with one version,
# so browsers never mix a new page with old cached scripts after a deploy.
# Run before each commit that changes the game:  sh tools/bump-version.sh
V=${1:-$(date +%Y%m%d%H%M)}
cd "$(dirname "$0")/.."
sed -i -E "s#(from '\./[a-z]+\.js)(\?v=[0-9A-Za-z]+)?'#\1?v=$V'#g" js/*.js
sed -i -E "s#(href=\"css/style\.css)(\?v=[0-9A-Za-z]+)?\"#\1?v=$V\"#; s#(src=\"js/main\.js)(\?v=[0-9A-Za-z]+)?\"#\1?v=$V\"#" index.html
sed -i -E "s#(from '\./js/[a-z]+\.js)(\?v=[0-9A-Za-z]+)?'#\1?v=$V'#g" balance.html sprites.html
echo "version $V"
