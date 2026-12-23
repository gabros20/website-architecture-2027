/**
 * Most hosts have one 404 page for the whole site. An address under /de/ that leads nowhere lands on the English
 * one, and this sends the visitor to the German one. <site-lost data-others="de fr"></site-lost>
 */
export class SiteLost extends HTMLElement {
  connectedCallback() {
    const folder = location.pathname.split("/")[1];
    if (folder && this.dataset.others?.split(" ").includes(folder)) location.replace(`/${folder}/404`);
  }
}

customElements.define("site-lost", SiteLost);
