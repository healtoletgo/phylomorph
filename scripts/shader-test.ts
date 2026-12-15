// The shader check's core, shared by `npm run shaders` (its own Chrome) and the smoke (its Chrome:
// the gate starts one browser, not two):
// every shader of the ink renderer (src/ink/gl.ts SHADERS) compiled and its programs linked in WebGL2,
// the real compiler.
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [new URL('../src/ink/gl.ts', import.meta.url).pathname],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const code = bundle.outputFiles[0]?.text ?? '';
const { SHADERS } = (await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)) as {
  SHADERS: Record<string, string>;
};
// the programs gl.ts makes: [vertex, fragment]
const PAIRS: [string, string][] = [
  ['VS_FIELD', 'FS_FIELD'],
  ['VS_PIECE', 'FS_PIECE'],
  ['VS_PROJECT_PIECE', 'FS_NONE'],
  ['VS_PROJECT_DROP', 'FS_NONE'],
  ['VS_FULL', 'FS_INK'],
  ['VS_MESH', 'FS_MESH'],
  ['VS_FULL', 'FS_CONTOUR'],
  ['VS_FULL', 'FS_SURFACE'],
  ['VS_FIELD', 'FS_LIGHT'],
  ['VS_FULL', 'FS_SKY'],
  ['VS_FULL', 'FS_TONE'],
];
/** the expression to evaluate in any page with WebGL2 */
export const shaderTest = `(()=>{const S=${JSON.stringify(SHADERS)};const P=${JSON.stringify(PAIRS)};
const gl=document.createElement('canvas').getContext('webgl2');if(!gl)return 'no webgl2';
const sh=(t,n)=>{const s=gl.createShader(t);gl.shaderSource(s,S[n]);gl.compileShader(s);
return gl.getShaderParameter(s,gl.COMPILE_STATUS)?s:null;};
const bad=[];const logs={};
for(const [v,f] of P){const a=sh(gl.VERTEX_SHADER,v),b=sh(gl.FRAGMENT_SHADER,f);
 if(!a||!b){bad.push(f);continue;}
 const p=gl.createProgram();gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))bad.push(f+' (link: '+gl.getProgramInfoLog(p)+')');}
if(bad.length){for(const n of Object.keys(S)){
const s=gl.createShader(n.startsWith('VS')?gl.VERTEX_SHADER:gl.FRAGMENT_SHADER);
gl.shaderSource(s,S[n]);gl.compileShader(s);
if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))logs[n]=gl.getShaderInfoLog(s);}}
return JSON.stringify({bad,logs});})()`;

/**
 * the verdict on the page's answer: a one-line summary when every shader compiles and links, else the failure in full
 */
export function shaderVerdict(answer: unknown): { ok: boolean; text: string } {
  const v = String(answer);
  let r: { bad: string[]; logs: Record<string, string> };
  try {
    r = JSON.parse(v);
  } catch (e) {
    return { ok: false, text: `shaders: FAILED, the page's answer is not JSON (${e}): ${v}` };
  }
  if (r.bad.length === 0)
    return { ok: true, text: `shaders: ${Object.keys(SHADERS).length} compile, ${PAIRS.length} programs link` };
  const logs = Object.entries(r.logs).map(([n, l]) => `${n}: ${l.split('\n').slice(0, 4).join('\n')}`);
  return { ok: false, text: [`shaders: FAILED ${r.bad.join(', ')}`, ...logs].join('\n') };
}
