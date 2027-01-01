# ink-reveal

One OGL triangle displays the responsive poster. With `data-light`, a broad highlight moves across the
paper. Without it, the reader starts an ink edge that follows the pointer: that is how rung 2 (Vanilla + Astro)
uses it, on the interaction tier, over `paper-stack`. The first draw and the reduced-motion still use zero
effect. The pause button stops the shared ticker subscription.

The default texture is `chair-room`; a page overrides it with the section's media. Standalone hosts without the
poster class use the supplied image URL. The scene manager pauses playback off screen and in hidden tabs.

## Measured weight

The scene with OGL costs 13.6 KiB brotli once activated, against a 45 KiB cap, and nothing before the reader
asks for it. Measured with `pnpm budget` on 21 Dec 2026.
