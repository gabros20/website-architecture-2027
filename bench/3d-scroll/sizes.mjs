// Optional ADR probes. Keep third-party candidates out of the starter dependency graph.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { brotliCompressSync } from 'node:zlib';
import { resolve } from 'node:path';
const kit = createRequire(new URL('../../code/package.json', import.meta.url));
const { build } = await import(kit.resolve('vite'));
const vendor = resolve('next/node_modules/three');
const ogl = kit.resolve('ogl');
const br = data => brotliCompressSync(data).length;
for (const [label, source] of [
  ['OGL core', `export { Renderer, Geometry, Texture, Mesh, Program } from "${ogl}"`],
  ['OGL + loader', `export { Renderer, Geometry, Texture, Mesh, Program, GLTFLoader } from "${ogl}"`],
  ['Three', `export { WebGLRenderer, Mesh, RawShaderMaterial, Scene, OrthographicCamera } from "${vendor}/build/three.module.js"`],
  ['Three + loader', `export { WebGLRenderer, Mesh, RawShaderMaterial, Scene, OrthographicCamera } from "${vendor}/build/three.module.js"; export { GLTFLoader } from "${vendor}/examples/jsm/loaders/GLTFLoader.js"`],
]) {
  const bundle = await build({
    configFile: false, logLevel: 'error',
    plugins: [{ name: 'probe', resolveId: id => id === 'probe' ? id : null, load: id => id === 'probe' ? source : null }],
    build: { write: false, minify: true, rolldownOptions: { input: 'probe', preserveEntrySignatures: 'strict' } },
  });
  const chunks = bundle.output.filter(out => out.type === 'chunk');
  console.log(label, chunks.reduce((sum,c) => sum + br(c.code),0), 'bytes br11');
}
for (const path of ['meshopt_decoder.module.js','draco/gltf/draco_decoder.wasm','draco/gltf/draco_wasm_wrapper.js','basis/basis_transcoder.js','basis/basis_transcoder.wasm']) {
  console.log(path, br(readFileSync(vendor+'/examples/jsm/libs/'+path)), 'bytes br11');
}
// Approximation only. Same four buffers, no lossy changes or reordering.
// Resolve the encoder used for this probe from the pinned benchmark install.
const { globSync } = await import('node:fs');
const [path] = globSync('next/node_modules/.pnpm/meshoptimizer@*/node_modules/meshoptimizer/meshopt_encoder.js');
const { MeshoptEncoder } = await import(resolve(path));
await MeshoptEncoder.ready;
const glb = readFileSync('../../code/public/iv/iv.glb');
const length = glb.readUInt32LE(12);
const doc = JSON.parse(glb.subarray(20,20+length));
const streams = doc.accessors.map(a => {
  const view = doc.bufferViews[a.bufferView];
  const start = 28 + length + view.byteOffset;
  const data = glb.subarray(start, start + view.byteLength);
  return MeshoptEncoder.encodeGltfBuffer(data, a.count, data.length/a.count, a.type === 'SCALAR' ? 'TRIANGLES' : 'ATTRIBUTES');
});
console.log('Complete GLB', br(glb), 'bytes br11. Meshopt streams only', br(Buffer.concat(streams)), 'bytes br11');
