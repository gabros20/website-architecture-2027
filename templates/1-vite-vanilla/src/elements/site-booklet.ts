import { address, parse, sheetOf, sheets, type Booklet, type Side } from "../lib/booklet.ts";

/**
 * Draws a booklet from two choices: how many pages and which paper. The page is complete without it: the partial has
 * the table for 16 pages, and this element replaces that with drawings. The choices are in the address, so a link
 * shows somebody else the same booklet. Its words come from the page too, in that page's language.
 */
export class SiteBooklet extends HTMLElement {
  #booklet: Booklet = parse(location.search);
  #open = 1;
  #picked = 0;

  connectedCallback() {
    for (const el of this.querySelectorAll<HTMLElement>("[data-needs-js]")) el.hidden = false;
    this.#input("pages").value = String(this.#booklet.pages);
    this.#input("paper").value = this.#booklet.paper;
    for (const type of ["input", "click", "submit"]) this.addEventListener(type, this);
    this.#draw();
  }

  handleEvent(event: Event) {
    const target = event.target as HTMLElement;
    if (event.type === "submit") event.preventDefault();
    else if (event.type === "input") {
      if (target === this.#input("open")) this.#turn(Number(this.#input("open").value));
      else {
        const paper = this.#input("paper").value === "a3" ? "a3" : "a4";
        this.#booklet = { pages: Number(this.#input("pages").value), paper };
        history.replaceState(null, "", address(this.#booklet) + location.hash);
        this.#draw();
      }
    } else if (event.type === "click") {
      const turned = target.closest<HTMLElement>(".leaf");
      const sheet = target.closest<HTMLElement>("[data-sheet]");
      if (turned) this.#turn(Number(turned.dataset.leaf) + (turned.classList.contains("turned") ? 0 : 1));
      else if (sheet) this.#pick(Number(sheet.dataset.sheet));
      else if (target.closest("[data-print]")) print();
    }
  }

  #input(name: string) {
    return this.querySelector<HTMLInputElement>(`[name=${name}]`)!;
  }

  #show(name: string, text: string) {
    this.querySelector(`[data-show=${name}]`)!.textContent = text;
  }

  /** A word in the page's language, from the data-attributes of the element. */
  #word(name: string, values: Record<string, string | number> = {}) {
    return this.dataset[name]!.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));
  }

  /** One side of a sheet, drawn in millimetres. */
  #drawn([left, right]: Side, side: "front" | "back", n: number) {
    const empty = this.#word("empty");
    const half = (page: number | null, x: number) =>
      `<rect x="${x}" width="148.5" height="210" class="${page === null ? "none" : ""}" />` +
      `<text x="${x + 74.25}" y="105" dy=".35em">${page ?? empty}</text>`;
    const label = this.#word("side", { name: this.#word(side, { n }), left: left ?? empty, right: right ?? empty });
    return `<svg viewBox="0 0 297 210" role="img" aria-label="${label}">${half(left, 0)}${half(right, 148.5)}<path d="M148.5 0v210" /></svg>`;
  }

  /** Everything that depends on the number of pages or the paper. */
  #draw() {
    const { pages, paper } = this.#booklet;
    const all = sheets(pages);
    const total = all.length * 4;

    this.#show("pages", String(pages));
    this.#show("sheets", String(all.length));
    this.#show("empty", String(total - pages));
    this.#show("size", paper === "a4" ? "A5" : "A4");

    this.querySelector(".book")!.innerHTML = Array.from({ length: total / 2 }, (_, i) =>
      leaf(i, pages, total / 2),
    ).join("");

    this.querySelector(".sheets")!.innerHTML = all
      .map(
        (sheet, i) => `<li class="sheet ${paper}" data-on="${i}">
          <button class="button quiet" data-sheet="${i}">${this.#word("sheet", { n: i + 1 })}</button>
          ${this.#drawn(sheet.front, "front", i + 1)}${this.#drawn(sheet.back, "back", i + 1)}
        </li>`,
      )
      .join("");

    this.#input("open").max = String(total / 2);
    this.#turn(Math.min(this.#open, total / 2));
    this.#pick(Math.min(this.#picked, all.length - 1));
  }

  /** Opens the booklet after this many leaves. Zero is the closed booklet. */
  #turn(open: number) {
    this.#open = open;
    this.#input("open").value = String(open);
    const leaves = [...this.querySelectorAll(".leaf")];
    for (const [i, el] of leaves.entries()) el.classList.toggle("turned", i < open);
    this.querySelector(".book")!.classList.toggle("closed", open === 0);
    this.querySelector(".book")!.classList.toggle("over", open === leaves.length);
    const words =
      open === 0
        ? this.#word("cover")
        : open === leaves.length
          ? this.#word("end")
          : this.#word("spread", { left: 2 * open, right: 2 * open + 1 });
    this.#show("spread", words);
    this.#input("open").setAttribute("aria-valuetext", words);
  }

  /** Marks a sheet, and the four pages it becomes. */
  #pick(sheet: number) {
    this.#picked = sheet;
    for (const el of this.querySelectorAll<HTMLElement>("[data-on]"))
      el.classList.toggle("picked", Number(el.dataset.on) === sheet);
    for (const el of this.querySelectorAll<HTMLElement>("[data-sheet]"))
      el.setAttribute("aria-pressed", String(Number(el.dataset.sheet) === sheet));
  }
}

/** One leaf of the booklet: an odd page in front and an even one behind it. */
function leaf(i: number, pages: number, leaves: number): string {
  const face = (where: string, n: number) =>
    `<div class="face ${where}" data-on="${sheetOf(n, pages)}">${n <= pages ? n : ""}</div>`;
  return `<div class="leaf" data-leaf="${i}" style="--i: ${i}; --from-back: ${leaves - i}">${face("front", 2 * i + 1)}${face("back", 2 * i + 2)}</div>`;
}

customElements.define("site-booklet", SiteBooklet);
