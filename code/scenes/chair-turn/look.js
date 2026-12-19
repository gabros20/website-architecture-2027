// Orthographic product shot. The short edge fits the square poster in either orientation.
// Both implementations use this exact projection, sRGB atlas and lighting.
export const vertex = /* glsl */ `
precision highp float;
in vec3 position, normal;
in vec2 uv;
uniform float progress, aspect;
out vec3 N, P;
out vec2 st;

void main() {
  float yaw = -0.62 + 6.28318530718 * progress;
  float c = cos(yaw), s = sin(yaw);
  mat3 turn = mat3(c,0.,-s, 0.,1.,0., s,0.,c);
  P = position;
  st = uv;
  N = turn * normal;
  vec3 p = turn * (position - vec3(0., .39, 0.));
  p.yz = mat2(.96,.28,-.28,.96) * p.yz;
  gl_Position = vec4(1.69 * p.xy * min(vec2(1.), vec2(1./aspect,aspect)), -p.z, 1.);
}`;

export const fragment = /* glsl */ `
precision highp float;
in vec3 N, P;
in vec2 st;
uniform sampler2D atlas;
out vec4 color;

void main() {
  vec3 n = normalize(N);
  vec3 light = normalize(vec3(-.72,.94,.46));
  vec3 eye = vec3(0.,.28,.96);
  float wool = step(st.y, .333);
  float key = max(dot(n, light), 0.);
  float rim = max(dot(n, normalize(vec3(.48,.6,-.7))), 0.);
  float spec = pow(max(dot(n, normalize(eye + light)), 0.), 34.);
  // Contact darkening where the turned legs and spindles enter the seat.
  float h = P.y - .086 * P.z;
  float contact = mix(.56, 1., smoothstep(.0,.08,abs(h-.35)));
  if (wool > .5) contact *= .78 + .22 * smoothstep(-.215, .06, P.z);
  vec3 albedo = texture(atlas,st).rgb;
  vec3 lit = albedo * (.32 + .15*n.y + .93*key + .52*rim) + mix(.16,.025,wool)*spec;
  color = vec4(pow(lit * contact, vec3(1./2.2)), 1.);
}`;
