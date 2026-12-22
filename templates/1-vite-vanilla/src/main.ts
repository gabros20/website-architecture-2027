// Each element is its own chunk and loads only on pages that contain its tag.
const elements: Record<string, () => Promise<unknown>> = {
  "site-theme": () => import("./elements/site-theme.ts"),
  "site-planner": () => import("./elements/site-planner.ts"),
};

for (const [tag, load] of Object.entries(elements)) if (document.querySelector(tag)) void load();
