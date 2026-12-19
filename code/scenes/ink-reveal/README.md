# ink-reveal

One OGL triangle displays the responsive poster. A broad highlight moves across the paper on Home
(`data-light`). On Forma the reader starts an ink edge that follows the pointer. The first draw and the
reduced-motion still use zero effect. The pause button stops the shared ticker subscription.

The default texture is `forma-room`. The hero overrides it with `fold`. Standalone hosts without the
poster class use the supplied image URL. The scene manager pauses playback off screen and in hidden tabs.

## Measured weight

The scene with OGL costs 13.2 KiB brotli against a 45 KiB cap. Together with the registry and shared
ticker the deferred scripts total 37.4 KiB on Home and Forma. Measured with `pnpm budget` on 18 Dec 2026.
