# regenerates sources.js (all .glsl files as one ES module: the renderer imports it)
import glob, json
d = {f: open(f).read() for f in sorted(glob.glob('*.glsl'))}
open('sources.js', 'w').write('export default ' + json.dumps(d) + ';\n')
