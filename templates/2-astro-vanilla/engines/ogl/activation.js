// @ts-check
/** Resolves at the next animation frame: activation steps each get their own frame. */
export const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

/**
 * Compiles and links the program once without blocking, where KHR_parallel_shader_compile exists, waiting a frame
 * at a time; the engine's own (synchronous) compile of the same source then hits the driver's cache.
 * @param {WebGL2RenderingContext} gl @param {string} vs @param {string} fs @param {AbortSignal} signal
 */
export async function warmProgram(gl, vs, fs, signal) {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  if (!ext) return;
  const v = /** @type {WebGLShader} */ (gl.createShader(gl.VERTEX_SHADER));
  const f = /** @type {WebGLShader} */ (gl.createShader(gl.FRAGMENT_SHADER));
  const program = /** @type {WebGLProgram} */ (gl.createProgram());
  gl.shaderSource(v, vs);
  gl.shaderSource(f, fs);
  gl.compileShader(v);
  gl.compileShader(f);
  gl.attachShader(program, v);
  gl.attachShader(program, f);
  gl.linkProgram(program);
  while (!signal.aborted && !gl.getProgramParameter(program, ext.COMPLETION_STATUS_KHR)) await nextFrame();
  gl.deleteProgram(program);
  gl.deleteShader(v);
  gl.deleteShader(f);
}
