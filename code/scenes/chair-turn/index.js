// @ts-check
import { Geometry, Mesh, Program, Texture } from 'ogl';
import { createOglEngine } from '../../engines/ogl/index.js';
import { nextFrame, warmProgram } from '../../engines/ogl/activation.js';
import { staticMesh } from '../../engines/ogl/static-mesh.js';
import { vertex, fragment } from './look.js';

/** @type {import('../contract').SceneModule['mount']} */
export async function mount(host, { canvas, assets, signal, maxDpr }) {
  const pin = host.closest('site-pin');
  const stage = host.closest('[data-pin-stage]');
  if (!pin || !(stage instanceof HTMLElement)) throw new Error('Missing turntable stage');
  const [model, image] = await Promise.all([assets.model, assets.atlas].map(url => fetch(url, { signal })));
  signal.throwIfAborted();
  if (!model.ok || !image.ok) throw new Error('Missing chair asset');
  const [buffer, blob] = await Promise.all([model.arrayBuffer(), image.blob()]);
  signal.throwIfAborted();
  const attributes = staticMesh(buffer);
  const engine = createOglEngine(canvas, { maxDpr, signal, model: true });
  const gl = /** @type {WebGL2RenderingContext & import('ogl').OGLRenderingContext} */ (engine.gl);
  try {
    const bitmap = await createImageBitmap(blob);
    engine.track(() => bitmap.close());
    signal.throwIfAborted();
    const prefix = '#version 300 es\n';
    await warmProgram(gl, prefix + vertex, prefix + fragment, signal);
    signal.throwIfAborted();
    const geometry = new Geometry(gl, attributes);
    engine.track(() => geometry.remove());
    const atlas = new Texture(gl, {
      image: /** @type {HTMLImageElement} */ (/** @type {unknown} */ (bitmap)),
      internalFormat: gl.SRGB8_ALPHA8, flipY: false, generateMipmaps: true,
    });
    engine.track(() => gl.deleteTexture(atlas.texture));
    const progress = { value: 0 };
    const aspect = { value: 1 };
    const program = new Program(gl, {
      vertex: prefix + vertex, fragment: prefix + fragment,
      uniforms: { progress, aspect, atlas: { value: atlas } },
    });
    engine.track(() => program.remove());
    if (!gl.getProgramParameter(program.program, gl.LINK_STATUS)) throw new Error('Chair shader failed');
    const mesh = new Mesh(gl, { geometry, program });
    await nextFrame();
    signal.throwIfAborted();
    atlas.update();
    await nextFrame();
    signal.throwIfAborted();

    // The pin already runs on the shared ticker. Read its inline value without a layout flush.
    let dirty = true;
    let draws = 0;
    const draw = () => {
      const p = Number(stage.style.getPropertyValue('--p'));
      if (!dirty && p === progress.value) return;
      dirty = false;
      progress.value = p;
      engine.draw(mesh);
      draws++;
    };
    const pause = () => pin.removeEventListener('site-pin:progress', draw);
    /** @type {import('../contract').SceneInstance} */
    const instance = {
      play() {
        pin.addEventListener('site-pin:progress', draw, { signal });
        draw();
      },
      pause,
      resize(w, h, dpr) {
        const { renderer } = engine;
        if (!dirty && renderer.width === w && renderer.height === h && renderer.dpr === dpr) return;
        dirty = true;
        engine.resize(w, h, dpr);
        aspect.value = w / Math.max(1, h);
        draw();
      },
      setReducedMotion(reduced) { if (reduced) pause(); },
      stats: () => ({ draws }),
      dispose() { pause(); engine.dispose(); },
    };
    instance.resize(host.clientWidth, host.clientHeight, maxDpr);
    performance.mark('chair:first-frame');
    return instance;
  } catch (error) {
    engine.dispose();
    throw error;
  }
}
