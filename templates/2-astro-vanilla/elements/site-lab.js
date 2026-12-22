// @ts-check
/**
 * <site-lab> <site-scene>…</site-scene> <div class="controls">…</div> <site-frames>…</site-frames> </site-lab>
 *
 * Connects controls to the scene beside them. Inputs by name: `scene` (radios, a scene id), `detail` (range, a power
 * of two around the scene's own size), `sharp` (radios, the share of the screen's pixels) and `repeat` (radios,
 * draws per frame). Every change clears the frame graph, so its numbers belong to the settings on screen.
 * The controls stay hidden without JavaScript: the poster and the text say what the section shows.
 */
export class SiteLab extends HTMLElement {
  /** @type {AbortController | null} */ #life = null;

  connectedCallback() {
    const life = (this.#life = new AbortController());
    const scene = /** @type {import('./site-scene.js').SiteScene | null} */ (this.querySelector('site-scene'));
    const frames = /** @type {import('./site-frames.js').SiteFrames | null} */ (this.querySelector('site-frames'));
    const inputs = /** @type {HTMLInputElement[]} */ ([...this.querySelectorAll('input')]);
    if (!scene) return;
    const value = (/** @type {string} */ name) => inputs.find((i) => i.name === name && (i.type !== 'radio' || i.checked))?.value ?? '';
    const cap = Math.min(devicePixelRatio || 1, innerWidth < 768 ? 1.5 : 2);

    const apply = (/** @type {Event} */ event) => {
      const id = value('scene');
      for (const note of /** @type {NodeListOf<HTMLElement>} */ (this.querySelectorAll('[data-about]'))) note.hidden = note.dataset.about !== id;
      scene.tune({ detail: 2 ** Number(value('detail')), repeat: Number(value('repeat')) });
      scene.setAttribute('data-max-dpr', String(cap * Number(value('sharp'))));
      scene.setAttribute('scene', id);
      // Choosing an effect asks for it, also under reduced motion, where it then draws one still frame.
      if (/** @type {HTMLInputElement} */ (event.target).name === 'scene') scene.start();
      frames?.reset();
    };
    this.addEventListener('input', apply, { signal: life.signal });
    // A browser that restores inputs on reload would show settings the scene doesn't have.
    for (const input of inputs) { input.checked = input.defaultChecked; input.value = input.defaultValue; }
    this.setAttribute('data-ready', '');
  }

  disconnectedCallback() {
    this.#life?.abort();
    this.#life = null;
  }
}

if (!customElements.get('site-lab')) customElements.define('site-lab', SiteLab);
