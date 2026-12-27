// Runs before first paint, so a saved theme never flashes. Kept out of the bundle because modules run later.
const showTheme = () => {
  try {
    const theme = localStorage.getItem("theme");
    if (theme) document.documentElement.dataset.theme = theme;
  } catch {}
};
showTheme();
// "Back" can bring a page as it was left, from before the theme was changed on the next one.
addEventListener("pageshow", (event) => event.persisted && showTheme());
