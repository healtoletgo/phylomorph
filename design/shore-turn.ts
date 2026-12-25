// The painting while it changes from one season or hour to another. It is drawn on a canvas for as long as the change
// lasts and is a still picture again afterwards, so an idle page draws nothing.
//
// Nothing fades as a whole. At nightfall the Sun goes down behind the horizon, the light leaves the far side of the sky
// first, and the Moon comes up; at dawn the reverse. A season comes over the land a cluster at a time, on the wind, with
// what the old one drops or the new one brings.

/** what shore.ts says of the paintings' frame, in their own pixels; x, y and r of the Sun and the Moon */
export type Frame = {
  width: number;
  height: number;
  coast: number;
  horizon: number;
  crest: number;
  sun: [number, number, number];
  inlandSun: [number, number, number];
  moon: [number, number, number];
};
export type Change = {
  /** nightfall, dawn, or a new season */
  kind: 'dusk' | 'dawn' | 'season';
  /** what blows across: from the tree, or down from the sky */
  falling: ('petals' | 'leaves' | 'snow')[];
  inland: boolean;
  seconds: number;
};

const VERTEX = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

const PAINTING = `#version 300 es
precision highp float;
uniform sampler2D before,after;
uniform vec2 frame,origin,view;   // the frame's size; where its corner is on the canvas, and the canvas, in its pixels
uniform float scale,t,edge;       // canvas pixels to one of the frame's, how far along, and the height the Sun and the Moon go behind
uniform vec3 sun,moon;
uniform int kind;                 // 0 a season, 1 nightfall, 2 dawn
uniform bool resumed;             // before is what the canvas last showed, not a painting
out vec4 colour;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec4 at(sampler2D s,vec2 p){return texture(s,p/frame);}
// the sky with its Sun or Moon taken out: each row carried across from both sides
vec4 clear(sampler2D s,vec2 p,vec3 o){
  float w=o.z*1.35,d=length(p-o.xy);
  if(d>w)return at(s,p);
  vec4 sky=mix(at(s,vec2(o.x-w-2.,p.y)),at(s,vec2(o.x+w+2.,p.y)),(p.x-o.x+w)/(2.*w));
  return p.y>edge?at(s,p):mix(sky,at(s,p),smoothstep(o.z*1.12,w,d));
}
// the Sun or the Moon itself, moved down by sunk
vec4 body(sampler2D s,vec2 p,vec3 o,float sunk){
  vec2 q=p-vec2(0,sunk); if(p.y>edge||length(q-o.xy)>o.z*1.3||q.y>edge)return vec4(0);
  vec4 c=at(s,q); float a=smoothstep(.06,.3,dot(c.rgb-clear(s,q,o).rgb,vec3(.3,.4,.3)));
  return vec4(c.rgb,1)*a;
}
void main(){
  vec2 px=vec2(gl_FragCoord.x/scale,view.y-gl_FragCoord.y/scale),p=px-origin;
  vec4 a=resumed?texture(before,vec2(px.x,view.y-px.y)/view):at(before,p),b=at(after,p);
  if(kind==0){
    // where little changes (the sky) it changes slowly; where much does, each cluster has its own moment, on the wind
    float much=smoothstep(.06,.22,length(a.rgb-b.rgb)),soft=mix(.7,.13,much);
    float own=.55*noise(p/20.)+.3*noise(p/7.+9.)+.15*noise(p/2.4),along=clamp((p.x-600.)/3000.,0.,1.);
    float start=mix(0.,(own*.62+along*.38)*(1.-soft),much);
    colour=mix(a,b,smoothstep(start,start+soft,t));
    return;
  }
  bool dusk=kind==1; vec3 going=dusk?sun:moon,coming=dusk?moon:sun;
  if(!resumed)a=clear(before,p,going);
  b=clear(after,p,coming);
  // nightfall leaves the Sun's side last; dawn comes from it first
  float far=clamp(length(p-sun.xy)/2200.,0.,1.),start=dusk?mix(.3,.17,far):mix(.12,.25,far);
  float k=smoothstep(start,start+.58,t); colour=mix(a,b,k);
  // the low light reddens round the Sun while it is going down or coming up
  float low=exp(-dot(p-sun.xy,(p-sun.xy)*vec2(1.,7.))/450000.)*4.*k*(1.-k)*step(p.y,edge);
  colour.rgb+=vec3(.20,.045,-.03)*low*colour.a;
  float down=dusk?sun.z*2.1:moon.z+edge-moon.y+4.,up=dusk?moon.z+edge-moon.y+4.:sun.z*2.1;
  float g=smoothstep(0.,.52,t),c=1.-smoothstep(.42,1.,t);
  if(!resumed){vec4 o=body(before,p,going,down*g*g);colour=mix(colour,vec4(o.rgb/max(o.a,1e-3),1.),o.a);}
  vec4 o=body(after,p,coming,up*c);colour=mix(colour,vec4(o.rgb/max(o.a,1e-3),1.),o.a);
}`;

const FALLING = `#version 300 es
uniform vec2 frame,origin,view; uniform float t,pixel,seconds; uniform int what; uniform vec4 crown;
out vec4 tint; out float turn; out float thin;
float hash(float n){return fract(sin(n*78.233)*43758.5453);}
void main(){
  float n=float(gl_VertexID)+float(what)*500.,born=hash(n)*.5,life=.34+.16*hash(n+.3),age=(t-born)/life,s=seconds*life*age;
  vec2 p; float size;
  if(what==2){ // snow, down the whole sky
    p=vec2(mix(-origin.x-220.,view.x-origin.x,hash(n+.1)),-origin.y-6.)+vec2(105.*s,mix(230.,350.,hash(n+.2))*s); p.x+=7.*sin(s*3.+n);
    size=mix(2.4,5.4,hash(n+.4)); tint=vec4(.95,.97,1.,.9);
  }else{ // from the crown, carried off to the right
    vec2 r=vec2(hash(n+.1),hash(n+.2))*2.-1.; p=crown.xy+r*crown.zw*vec2(1.,sqrt(max(0.,1.-r.x*r.x)));
    p+=vec2(mix(200.,400.,hash(n+.5))*s,50.*s*s+13.*sin(s*4.+n)); size=mix(6.,10.5,hash(n+.4));
    vec3 one=what==1?vec3(.78,.36,.13):vec3(.97,.80,.84),two=what==1?vec3(.90,.62,.22):vec3(1.,.93,.94); tint=vec4(mix(one,two,hash(n+.6)),.95);
  }
  turn=n+s*mix(2.,5.,hash(n+.7)); thin=what==2?1.:.35+.3*abs(sin(turn*1.7));
  size*=step(0.,age)*step(age,1.)*smoothstep(0.,.1,age)*(1.-smoothstep(.85,1.,age));
  vec2 v=(p+origin)/view*2.-1.; gl_Position=vec4(v.x,-v.y,0,1); gl_PointSize=max(size*pixel*1.6,.001);
}`;
const FLECK = `#version 300 es
precision highp float; in vec4 tint; in float turn; in float thin; out vec4 colour; uniform float light;
void main(){vec2 q=gl_PointCoord*2.-1.; q=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*q; q.y/=thin;
  float a=(1.-smoothstep(.7,1.,length(q)))*tint.a; if(a<.01)discard; colour=vec4(tint.rgb*light*a,a);}`;

/** makes the turner for one box of painting. Throws, with the reason, where the browser cannot draw it */
export function turner(box: HTMLElement, frame: Frame) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
  if (!gl) throw new Error('this browser has no WebGL 2');
  const program = (vertex: string, fragment: string, name: string) => {
    const p = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const s = gl.createShader(type);
      if (!s) throw new Error(`no shader could be made for ${name}`);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(`the ${name} shader does not compile: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(`the ${name} shaders do not link: ${gl.getProgramInfoLog(p)}`);
    const found = new Map<string, WebGLUniformLocation | null>();
    return {
      p,
      at: (u: string) => {
        if (!found.has(u)) found.set(u, gl.getUniformLocation(p, u));
        return found.get(u) ?? null;
      },
    };
  };
  const painting = program(VERTEX, PAINTING, 'painting');
  const falling = program(FALLING, FLECK, 'falling');
  gl.bindVertexArray(gl.createVertexArray());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const texture = (unit: number) => {
    const made = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, made);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const)
      gl.texParameteri(gl.TEXTURE_2D, k, v);
  };
  texture(0);
  texture(1);

  let now: { draw: () => void; end: () => void } | null = null;

  /** draws the change from one painting to the next; `done` is called once, however it ends */
  const turn = (before: TexImageSource, after: TexImageSource, change: Change, done: () => void) => {
    const resumed = now !== null;
    gl.activeTexture(gl.TEXTURE0);
    if (now) {
      // pressed again before the last change was over: go on from what is on the canvas
      now.draw();
      gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, canvas.width, canvas.height, 0);
      now.end();
    } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, before);
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, after);
    const wrong = gl.getError();
    if (wrong) throw new Error(`the graphics chip refused the paintings (error ${wrong})`);

    const began = performance.now();
    const night = change.kind === 'dusk';
    const draw = () => {
      const t = Math.min(1, (performance.now() - began) / (change.seconds * 1000));
      // the painting's own place in the box, as the style sheet sets it
      const css = getComputedStyle(box);
      const unit = Number.parseFloat(css.getPropertyValue('--drawn')) / frame.height;
      const dpr = Math.min(devicePixelRatio, 2);
      const [w, h] = [box.clientWidth, box.clientHeight];
      const [cw, ch] = [Math.round(w * dpr), Math.round(h * dpr)];
      if (canvas.width !== cw || canvas.height !== ch) [canvas.width, canvas.height] = [cw, ch];
      gl.viewport(0, 0, cw, ch);
      const left = Number.parseFloat(css.getPropertyValue('--drawn-left')) / unit;
      const place = (u: (n: string) => WebGLUniformLocation | null) => {
        gl.uniform2f(u('frame'), frame.width, frame.height);
        gl.uniform2f(u('origin'), left, h / unit - frame.height);
        gl.uniform2f(u('view'), w / unit, h / unit);
        gl.uniform1f(u('t'), t);
      };
      gl.disable(gl.BLEND);
      gl.useProgram(painting.p);
      place(painting.at);
      const scale = unit * (cw / w);
      gl.uniform1f(painting.at('scale'), scale);
      gl.uniform1i(painting.at('before'), 0);
      gl.uniform1i(painting.at('after'), 1);
      gl.uniform1f(painting.at('edge'), change.inland ? frame.crest : frame.horizon);
      gl.uniform3f(painting.at('sun'), ...(change.inland ? frame.inlandSun : frame.sun));
      gl.uniform3f(painting.at('moon'), ...frame.moon);
      gl.uniform1i(painting.at('kind'), change.kind === 'season' ? 0 : night ? 1 : 2);
      gl.uniform1i(painting.at('resumed'), resumed ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!change.falling.length) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(falling.p);
      place(falling.at);
      gl.uniform1f(falling.at('pixel'), scale);
      gl.uniform1f(falling.at('seconds'), change.seconds);
      gl.uniform1f(falling.at('light'), matchDusk() ? 0.55 : 1);
      gl.uniform4f(falling.at('crown'), frame.coast + 300, frame.horizon - 205, 270, 85);
      for (const what of change.falling) {
        gl.uniform1i(falling.at('what'), { petals: 0, leaves: 1, snow: 2 }[what]);
        gl.drawArrays(gl.POINTS, 0, what === 'snow' ? 260 : 70);
      }
    };
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      if (now === mine) now = null;
      done();
    };
    const mine = { draw, end };
    now = mine;
    const step = () => {
      if (over) return;
      if (performance.now() - began >= change.seconds * 1000 || gl.isContextLost()) {
        canvas.remove();
        end();
        return;
      }
      draw();
      requestAnimationFrame(step);
    };
    draw();
    box.append(canvas);
    requestAnimationFrame(step);
  };
  const matchDusk = () => getComputedStyle(document.documentElement).colorScheme === 'dark';
  return turn;
}
