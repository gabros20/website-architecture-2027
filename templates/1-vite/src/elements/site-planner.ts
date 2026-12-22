import { changeDays, emptyPlan, parsePlan, toggle, totals, type Item, type Plan } from "../lib/plan.ts";

/**
 * Turns the tool list into a planner. The page is complete without it: the cards are HTML, and this element reads
 * their data-tool, data-day and data-weight, then shows the buttons and the sum.
 */
export class SitePlanner extends HTMLElement {
  #items: Item[] = [];
  #plan: Plan = emptyPlan;

  connectedCallback() {
    this.#items = [...this.querySelectorAll<HTMLElement>("[data-tool]")].map((el) => ({
      id: el.dataset.tool!,
      day: Number(el.dataset.day),
      weight: Number(el.dataset.weight),
    }));
    try {
      this.#plan = parsePlan(localStorage.getItem("plan"));
    } catch {}
    for (const el of this.querySelectorAll<HTMLElement>("[data-needs-js]")) el.hidden = false;
    this.addEventListener("click", this);
    this.#draw();
  }

  handleEvent(event: Event) {
    const button = (event.target as Element).closest("button");
    if (!button) return;
    const { add, days } = button.dataset;
    if (add) this.#plan = toggle(this.#plan, add);
    else if (days) this.#plan = changeDays(this.#plan, Number(days));
    else if ("clear" in button.dataset) this.#plan = { ...this.#plan, picked: [] };
    try {
      localStorage.setItem("plan", JSON.stringify(this.#plan));
    } catch {}
    this.#draw();
  }

  #draw() {
    const sum = totals(this.#plan, this.#items);
    const text: Record<string, string> = {
      days: `${this.#plan.days} ${this.#plan.days === 1 ? "day" : "days"}`,
      count: String(sum.count),
      weight: `${sum.weight.toFixed(1)} kg`,
      cost: `€${sum.cost}`,
    };
    for (const el of this.querySelectorAll<HTMLElement>("[data-show]")) el.textContent = text[el.dataset.show!] ?? "";
    for (const el of this.querySelectorAll<HTMLElement>("[data-add]"))
      el.setAttribute("aria-pressed", String(this.#plan.picked.includes(el.dataset.add!)));
  }
}

customElements.define("site-planner", SitePlanner);
