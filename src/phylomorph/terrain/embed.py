# regenerates sources.js (all .glsl files as one script) so index.html also works from file://
import glob, json
d = {f: open(f).read() for f in sorted(glob.glob('*.glsl'))}
open('sources.js', 'w').write('window.SRC = ' + json.dumps(d) + ';\n')
