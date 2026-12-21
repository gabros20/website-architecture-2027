// Paper slabs, vermilion blocks, an ink ring, and a ground the same colour as the page with soft contact shadows.
// Lit like scenes/chair-turn/look.js: a broad key from the upper left, a fill and a satin highlight. One program,
// one draw: `mat` picks the material (0 ground, 1 slab, 2 block, 3 block with an open, hatched top, 4 ring).
export const vertex = /* glsl */ `
precision highp float;
in vec3 position, normal;
in float mat;
uniform mat4 viewProj;
uniform vec2 shift;
out vec3 W, N;
out float M;

void main() {
  W = position;
  N = normal;
  M = mat;
  gl_Position = viewProj * vec4(position, 1.);
  // Lens shift: moves the subject off the text without turning the camera.
  gl_Position.xy += shift * gl_Position.w;
}`;

export const fragment = /* glsl */ `
precision highp float;
in vec3 W, N;
in float M;
uniform vec3 paper, mark, ink, ground, eye;
uniform vec4 stones[8];
uniform int count;
// The stop on screen (0 overview, i + 1 stone i): the stone the camera stands at glows warm from below.
uniform float focus;
out vec4 color;

void main() {
  vec3 n = normalize(N);
  if (M < .5) {
    // Ground: unlit, so it matches the page behind the canvas; only the contact shadows darken it.
    float shade = 0., glow = 0.;
    for (int i = 0; i < 8; i++) {
      if (i >= count) break;
      vec4 s = stones[i];
      vec2 d = abs(W.xz - s.xy - vec2(.12, .06)) - s.zw;
      float dist = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
      shade = max(shade, .3 * exp(-max(dist, 0.) * 3.2));
      // Light spilling out from under the active stone: centred on it, wider than its shadow.
      vec2 g = abs(W.xz - s.xy) - s.zw;
      float near = max(0., 1. - abs(focus - float(i + 1)));
      glow = max(glow, near * exp(-max(length(max(g, 0.)), 0.) * 1.6));
    }
    vec3 base = ground * (1. - shade * (1. - .7 * glow));
    color = vec4(pow(mix(base, mark, .42 * glow), vec3(1. / 2.2)), 1.);
    return;
  }
  vec3 albedo = M < 1.5 ? paper : M < 3.5 ? mark : ink;
  if (M > 2.5 && M < 3.5 && n.y > .9) albedo = mix(paper, mark, step(.5, fract((W.x + W.z) * 7.)));
  vec3 light = normalize(vec3(-.8, .9, .45));
  float key = max(dot(n, light), 0.);
  float fill = max(dot(n, normalize(vec3(.6, .4, .7))), 0.);
  float spec = pow(max(dot(n, normalize(light + normalize(eye - W))), 0.), 24.);
  vec3 lit = albedo * (.48 + .08 * n.y + .6 * key + .2 * fill) + .035 * spec;
  // Bounce from the glow onto the active stone's lower sides.
  for (int i = 0; i < 8; i++) {
    if (i >= count) break;
    float near = max(0., 1. - abs(focus - float(i + 1)));
    float side = step(abs(W.x - stones[i].x), stones[i].z + .02) * (1. - step(.5, n.y));
    lit += mark * .22 * near * side * exp(-W.y * 2.5);
  }
  color = vec4(pow(lit, vec3(1. / 2.2)), 1.);
}`;
