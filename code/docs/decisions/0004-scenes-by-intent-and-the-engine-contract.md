# 0004: Scenes by intent and the engine contract

**Context.** Rich motion (WebGL, Rive, Spline) is the expensive part of the site and the most likely to change
engines.

**Decision.** Scenes are named by creative intent (`ink-reveal`), implement one contract
(`docs/engine-contract.md`), and reach their library through an engine adapter. They load by tier through one
registry with dynamic imports; one heavy scene animates at a time. The starter's engine is OGL
(13.2 KB brotli for the scene after activation, OGL included).

**Consequences.** Swapping an engine touches one adapter and its scenes. A new engine needs a decision record and
a measured weight.
