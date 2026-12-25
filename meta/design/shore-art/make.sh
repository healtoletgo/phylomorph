#!/bin/zsh
# The site's paintings, from the masters and the references: zsh meta/design/shore-art/make.sh (about 20 s; needs numpy, scipy, Pillow, cwebp)
set -e
here=${0:A:h}; out=${1:-$here/../../../docs/phylomorph/img/shore}; work=$(mktemp -d)
python3 $here/seasons.py $work & python3 $here/water.py $work & wait
print -l {spring,summer,fall,winter}-{dawn,dusk}{,-inland} | xargs -P 6 -I{} cwebp -quiet -q 82 -alpha_q 90 -m 5 -sharp_yuv $work/{}.png -o $out/{}.webp
for f in sea-dawn sea-dusk; do cwebp -quiet -q 74 -m 6 $work/$f.png -o $out/$f.webp; done
for f in shore-dawn shore-dusk; do cwebp -quiet -q 86 -m 6 $work/$f.png -o $out/$f.webp; done
