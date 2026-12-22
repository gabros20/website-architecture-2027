/**
 * Most hosts have one 404 page for the whole site. An address under /hu/ that leads nowhere lands on the English
 * one, and this sends the visitor to the Hungarian one. <site-lost data-other="hu"></site-lost>
 */
export class SiteLost extends HTMLElement {
  connectedCallback() {
    const folder = location.pathname.split("/")[1];
    if (folder === this.dataset.other) location.replace(`/${folder}/404`);
  }
}

customElements.define("site-lost", SiteLost);
