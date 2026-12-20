// Orthographic product shot. The short edge fits the square poster in either orientation.
// Both implementations use this exact projection, sRGB atlas and lighting.
export const vertex = /* glsl */ `
precision highp float;
in vec3 position, normal;
in vec2 uv;
uniform float progress, aspect;
out vec3 N;
out vec2 st;

void main() {
  float yaw = 1.14 + 6.28318530718 * progress;
  float c = cos(yaw), s = sin(yaw);
  mat3 turn = mat3(c,0.,-s, 0.,1.,0., s,0.,c);
  st = uv;
  N = turn * normal;
  vec3 p = turn * (position - vec3(0., .38, 0.));
  p.yz = mat2(.9887,.15,-.15,.9887) * p.yz;
  gl_Position = vec4(1.56 * p.xy * min(vec2(1.), vec2(1./aspect,aspect)), -p.z, 1.);
}`;

export const fragment = /* glsl */ `
precision highp float;
in vec3 N;
in vec2 st;
uniform sampler2D atlas;
out vec4 color;

void main() {
  vec3 n = normalize(N);
  vec3 light = normalize(vec3(-.85,.64,.43));
  vec3 eye = vec3(0.,.15,.9887);
  float key = max(dot(n, light), 0.);
  float fill = max(dot(n, normalize(vec3(.56,.5,-.65))), 0.);
  float spec = pow(max(dot(n, normalize(eye + light)), 0.), 18.);
  vec3 albedo = texture(atlas,st).rgb;
  vec3 lit = albedo * (.45 + .14*n.y + .82*key + .24*fill) + .045*spec;
  color = vec4(pow(lit, vec3(1./2.2)), 1.);
}`;
