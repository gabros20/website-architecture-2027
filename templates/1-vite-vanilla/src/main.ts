// Every file in elements/ is a custom element, named after its file. Each loads only on pages that contain its tag.
const elements = import.meta.glob("./elements/site-*.ts");
for (const [file, load] of Object.entries(elements))
  if (document.querySelector(file.slice("./elements/".length, -".ts".length))) void load();
