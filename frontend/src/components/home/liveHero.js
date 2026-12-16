// Brings the home banner to life. The picture itself is never changed: a small WebGL program bends it a
// little around each character, every frame. heroMotion.webp says which part of the picture belongs to whom.
// All sizes below are in picture pixels (the banner is 1535 x 1024). The words in the picture never move.

const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v; uniform sampler2D pic, map; uniform float t; uniform vec4 blink;
const vec2 S = vec2(1535., 1024.);

vec3 part(float n) {                                  // three masks at a time from the 2 x 3 sheet
  vec2 c = vec2(mod(n, 2.), floor(n / 2.)), u = clamp(v, vec2(.002, .003), vec2(.998, .997));
  return texture2D(map, (c + u) / vec2(2., 3.)).rgb;
}
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec2 turn(vec2 p, vec2 c, float a) { vec2 d = p - c; return vec2(-d.y, d.x) * a; }     // small turn around a point
float wave(float speed, float shift) { return sin(t * speed + shift) * .7 + sin(t * speed * .57 + shift * 2.3) * .3; }
float breath(float speed, float shift) { float s = sin(t * speed + shift); return s * .5 + .5; }
float spot(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return exp(-dot(d, d)); }

/* A closing eyelid: skin colour comes down over the eye with a dark lash line at its edge. */
vec3 lid(vec3 col, vec2 q, vec2 c, vec2 r, vec3 skin, float shut) {
  vec2 d = (q - c) / r; float inside = 1. - smoothstep(.75, 1.05, length(d)), edge = mix(-1.15, .72, shut) - d.x * d.x * .25;
  vec3 k = skin * (1. - .25 * smoothstep(-.2, .8, d.y)); k = mix(k, skin * .18, smoothstep(.42, .05, abs(d.y - edge)));
  return mix(col, k, inside * smoothstep(edge + .22, edge - .1, d.y) * step(.02, shut));
}

void main() {
  vec2 p = v * S; float still = smoothstep(757., 744., p.y);               // nothing moves on the four cards
  vec3 a = part(0.) * still, b = part(1.) * still, c = part(2.) * still, d = part(3.) * still, e = part(4.) * still, f = part(5.) * still;
  vec2 o = vec2(0.);

  // dragon: the head sways, the jaw opens, a slow wave runs through the body
  float roar = pow(breath(.62, 1.), 3.);
  o += a.r * (turn(p, vec2(70., 90.), .046 * wave(.8, 0.)) + vec2(5. * wave(.5, 2.), 0.));
  o += a.g * turn(p, vec2(172., 122.), .11 * roar);
  o += a.b * (1. - a.r) * vec2(4.5 * sin(t * 1.1 - p.y * .022), 3.6 * sin(t * 1.1 - p.x * .03 + 1.));

  // blossom tree, sail and ship
  o += b.r * vec2(2.6 * sin(t * 1.5 + p.y * .035) + 1.2 * sin(t * 2.7 + p.x * .06), 1.4 * sin(t * 1.9 + p.x * .05));
  float tied = smoothstep(395., 470., p.y + p.x * -.28);
  o += b.g * tied * vec2(5.5 * sin(t * 2.1 - p.x * .045 + p.y * .012), 1.8 * sin(t * 2.1 - p.x * .05));
  o += b.b * (turn(p, vec2(60., 640.), .012 * wave(.9, 0.)) + vec2(0., 1.6 * wave(.9, 1.3)));

  // viking: chest rises, the head looks around a little
  float up = clamp((750. - p.y) / 190., 0., 1.);
  o += c.r * vec2(5. * wave(.45, .5) * smoothstep(605., 525., p.y), -6. * breath(1.35, 0.) * up);
  // roman: breathing, and the cloak moves in the wind
  o += c.g * vec2(4.5 * wave(.5, 3.) * smoothstep(628., 585., p.y), -4.6 * breath(1.5, 1.) * up);
  o += c.g * smoothstep(630., 730., p.y) * vec2(4.6 * sin(t * 1.9 + p.x * .07 - p.y * .03), 0.);
  // goddess: breathing, a small nod, and the hair sways
  o += c.b * (vec2(0., -4.2 * breath(1.2, 2.) * clamp((350. - p.y) / 130., 0., 1.)) + smoothstep(235., 175., p.y) * turn(p, vec2(1385., 215.), .028 * wave(.55, 1.)));
  o += c.b * smoothstep(1392., 1440., p.x) * smoothstep(95., 150., p.y) * vec2(3.8 * sin(t * 1.4 - p.y * .035), 0.);

  // lion: breathing and nodding, with wind in the mane
  o += d.r * (turn(p, vec2(1290., 430.), .034 * wave(.6, 4.)) + vec2(0., -3. * breath(1.25, 3.)));
  o += d.r * smoothstep(1200., 1245., p.x) * vec2(3.2 * sin(t * 2.2 + p.y * .07 - p.x * .05), 1.6 * sin(t * 1.8 + p.x * .06));
  // warrior with the feather headdress
  o += d.g * vec2(3.4 * wave(.5, 2.) * smoothstep(705., 640., p.y), -4.2 * breath(1.4, 4.) * up);
  o += d.b * smoothstep(1084., 1165., p.x) * vec2(1.5 * sin(t * 2.3 + p.y * .05), 6. * sin(t * 2.3 - p.x * .05 + p.y * .03));
  // wizard: breathing, a slow nod, and a moving beard
  o += e.r * vec2(5. * wave(.45, 5.) * smoothstep(650., 560., p.y), -4.6 * breath(1.15, 5.) * clamp((750. - p.y) / 150., 0., 1.));
  o += e.g * smoothstep(555., 640., p.y) * vec2(5. * sin(t * 1.6 - p.y * .04), 0.);

  // the two flying dragons flap and glide
  for (int i = 0; i < 2; i++) {
    vec2 m = i == 0 ? vec2(945., 590.) : vec2(1016., 528.); float w = i == 0 ? 62. : 27.; vec2 r = p - m;
    float near = smoothstep(1.45, .85, length(r / vec2(w, w * .72))), tip = min(abs(r.x) / w, 1.2), flap = sin(t * (i == 0 ? 3.4 : 4.6) + float(i) * 2.);
    o += near * vec2(3. * wave(.7, float(i)), w * .20 * flap * tip * tip - w * .07 * flap + 2. * wave(.9, 1.));
  }
  // the small folk figures at the bottom dance
  float band = smoothstep(921., 934., p.y) * smoothstep(1000., 988., p.y), foot = clamp((994. - p.y) / 62., 0., 1.);
  o += band * vec2(3.4 * foot * sin(t * 2.6 + p.x * .021), -1.5 * foot * abs(sin(t * 2.6 + p.x * .021)));
  // clouds drift slowly
  o += f.g * vec2(5. * sin(t * .22 + p.y * .012) + 3. * sin(t * .31 + p.x * .009), 2.4 * sin(t * .27 + p.x * .014));
  // open water
  o += f.r * vec2(2.6 * sin(t * 1.7 + p.y * .16), 1.5 * sin(t * 2.1 + p.x * .07));

  o *= 1. - f.b;                                                          // the logo and the words stay still
  vec2 q = p - o; vec3 col = texture2D(pic, q / S).rgb;

  // waterfalls: the water keeps falling. Two copies fade into each other, so there is no jump.
  if (e.b > .01) {
    vec2 down = p.x < 450. ? vec2(6., 26.) : vec2(9., 26.); float x = fract(t * .75), y = fract(x + .5);
    vec3 w1 = texture2D(pic, (p - down * (x - .5)) / S).rgb, w2 = texture2D(pic, (p - down * (y - .5)) / S).rgb;
    vec3 w = mix(w1, w2, abs(x * 2. - 1.)); float wet = smoothstep(.22, .5, max(dot(w, vec3(.34)), dot(col, vec3(.34))));
    col = mix(col, w * 1.06, e.b * (.35 + .65 * wet));
  }
  // eyes
  col = lid(col, q, vec2(1350.5, 130.5), vec2(8.5, 5.5), vec3(.52, .32, .18), blink.x);
  col = lid(col, q, vec2(1197., 386.5), vec2(9., 5.), vec3(.50, .32, .13), blink.y);
  col = lid(col, q, vec2(1433., 536.), vec2(9., 5.), vec3(.30, .16, .08), blink.z);
  col = lid(col, q, vec2(204., 97.), vec2(10., 6.5), vec3(.30, .29, .17), blink.w);

  // light: the wizard's staff, the dragon's eye, the goddess's staff, the sun and the stars
  float fire = .62 + .22 * sin(t * 5.1) * sin(t * 3.3) + .16 * sin(t * 9.7);
  col += vec3(1., .58, .18) * fire * (.55 * spot(p, vec2(1358., 488.), vec2(20.)) + .20 * spot(p, vec2(1362., 492.), vec2(75.)));
  col += vec3(1., .55, .1) * (1. - blink.w) * (.15 + .45 * roar) * spot(q, vec2(205., 97.), vec2(8.));
  col += vec3(.2, .55, 1.) * (.16 + .14 * sin(t * 1.3)) * spot(p, vec2(1486., 94.), vec2(26.));
  col += vec3(1., .62, .25) * (.10 + .08 * sin(t * .9)) * spot(p, vec2(828., 607.), vec2(95., 55.));
  float star = f.g * (1. - f.b) * smoothstep(.30, .55, dot(col, vec3(.33))) * smoothstep(230., 150., p.y) * smoothstep(760., 690., p.x);
  col *= 1. + star * .75 * sin(t * 2.4 + hash(floor(p / 7.)) * 40.);

  // petals from the blossom tree, and sparks over the fire and the sunset
  if (p.x < 420. && p.y > 230. && p.y < 752.) for (int i = 0; i < 9; i++) {
    float n = float(i), s = fract(t * (.045 + .012 * hash(vec2(n, 3.))) + hash(vec2(n, 7.))), z = t * 2. + n * 2.1;
    vec2 k = vec2(20. + 90. * hash(vec2(n, 1.)) + s * 250. + 14. * sin(s * 14. + n), 260. + 80. * hash(vec2(n, 5.)) + s * 430.), r = p - k;
    r = mat2(cos(z), -sin(z), sin(z), cos(z)) * r; r.y /= .35 + .5 * abs(sin(z * .7));
    col = mix(col, vec3(.96, .62, .62), .85 * smoothstep(3.6, 2., length(r * vec2(.8, 1.))) * smoothstep(0., .08, s) * smoothstep(1., .85, s));
  }
  if (p.x > 1270. && p.y > 250. && p.y < 560.) for (int i = 0; i < 8; i++) {
    float n = float(i) + 20., s = fract(t * (.13 + .07 * hash(vec2(n, 3.))) + hash(vec2(n, 7.)));
    vec2 k = vec2(1358. + (hash(vec2(n, 1.)) - .5) * 44. + 16. * sin(s * 9. + n), 486. - s * 170.);
    col += vec3(1., .6, .2) * (1. - s) * smoothstep(0., .1, s) * spot(p, k, vec2(1.9));
  }
  gl_FragColor = vec4(col, 1.);
}`;

const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

/** Starts the animation on a canvas. Returns a function that stops it and frees the memory. */
export function startLiveHero(canvas, pictureSrc, mapSrc, { onReady, onFail, fps = 30 } = {}) {
  let gl = null, raf = 0, dead = false, seen = true, last = 0, clock = 0, uT, uB;
  const eyes = [2.5, 4, 6, 3.2].map((next) => ({ next, at: -1 }));
  const fail = () => { if (!dead) { cancelAnimationFrame(raf); onFail?.(); } };

  function setup(pic, map) {
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) return false;
    const prog = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); }
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn('Live banner is off:', gl.getProgramInfoLog(prog)); return false; }
    gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    [[pic, 'pic'], [map, 'map']].forEach(([img, name], n) => {
      gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.uniform1i(gl.getUniformLocation(prog, name), n);
    });
    uT = gl.getUniformLocation(prog, 't'); uB = gl.getUniformLocation(prog, 'blink'); return true;
  }
  function size() {
    const w = Math.max(2, Math.min(1535, Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2)))), h = Math.round(w * 1024 / 1535);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  }
  function draw(time) {
    size();
    const shut = eyes.map((e) => {                       // each eye blinks at its own random moments
      if (e.at < 0 && time > e.next) e.at = time; if (e.at < 0) return 0;
      const s = (time - e.at) / 0.34; if (s >= 1) { e.at = -1; e.next = time + 2.5 + Math.random() * 4.5; return 0; } return Math.sin(Math.PI * s);
    });
    gl.uniform1f(uT, time); gl.uniform4f(uB, ...shut); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(now) {
    raf = requestAnimationFrame(loop); const gap = now - last; if (gap < 1000 / fps - 4) return;
    last = now; clock += Math.min(gap, 100) / 1000; draw(clock);     // after a pause it goes on from where it stopped
  }
  const play = () => { cancelAnimationFrame(raf); if (!dead && gl && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; play(); });
  const lost = (e) => { e.preventDefault(); fail(); };

  Promise.all([load(pictureSrc), load(mapSrc)]).then(([pic, map]) => {
    if (dead) return; if (!setup(pic, map)) { fail(); return; }
    canvas.addEventListener('webglcontextlost', lost); draw(0); onReady?.(); watch.observe(canvas); document.addEventListener('visibilitychange', play); play();
  }).catch(fail);

  return () => {
    dead = true; cancelAnimationFrame(raf); watch.disconnect(); document.removeEventListener('visibilitychange', play); canvas.removeEventListener('webglcontextlost', lost);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  };
}
