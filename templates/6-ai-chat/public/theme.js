// Runs before first paint, so a saved theme never flashes. Kept out of the bundle because modules run later.
try {
  const theme = localStorage.getItem("theme");
  if (theme) document.documentElement.dataset.theme = theme;
} catch {}
