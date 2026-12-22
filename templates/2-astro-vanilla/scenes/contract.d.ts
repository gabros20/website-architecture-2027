// The scene and engine contract. Every scene implements SceneModule, usually through an engine adapter.
// Documented in docs/engine-contract.md.

export interface Ticker {
  /** Subscribe to the shared loop. Returns an unsubscribe function. */
  add(fn: (time: number, deltaTime: number, frame: number) => void): () => void;
  remove(fn: (time: number, deltaTime: number, frame: number) => void): void;
}

export interface SceneMountOptions {
  canvas: HTMLCanvasElement;
  /** Resolved URLs from scene.json media ids (and per-use overrides). */
  assets: Record<string, string>;
  /** The shared loop. */
  ticker: Ticker;
  /** Aborted on removal or navigation; check it after every await. */
  signal: AbortSignal;
  reducedMotion: boolean;
  maxDpr: number;
}

export interface SceneSettings {
  /** How fine the effect is: 1 is the scene's own size, 2 twice as fine. */
  detail?: number;
  /** Draws per frame. More than 1 only adds load, to find the point where a device starts to miss frames. */
  repeat?: number;
}

export interface SceneInstance {
  play(): void;
  pause(): void;
  resize(width: number, height: number, dpr: number): void;
  /** Live preference change. */
  setReducedMotion(reduced: boolean): void;
  /** One static frame, if the scene supports it. */
  renderStill?(): void;
  /** Optional settings a page can change while the scene runs (elements/site-lab.js). A paused scene redraws once. */
  tune?(settings: SceneSettings): void;
  /** Optional counters for elements/site-meter.js: frames drawn since mount (a scene that draws only on change). */
  stats?(): { draws: number };
  /** Idempotent; frees GPU memory, listeners, workers and timers. */
  dispose(): void;
}

export interface SceneModule {
  /**
   * Resolves only after the first valid frame is drawn (the element then waits for it to be presented before
   * fading the canvas in). Spread the work over frames: decode off the main thread (createImageBitmap), compile
   * without blocking (KHR_parallel_shader_compile), upload in a frame of its own. No activation frame over 50 ms.
   */
  mount(host: HTMLElement, opts: SceneMountOptions): Promise<SceneInstance>;
}
