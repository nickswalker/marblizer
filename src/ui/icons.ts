// The app's icon set. Every icon is drawn on a 24x24 grid with a 1.5 unit
// round-capped stroke in currentColor, inside a ~2.5 unit margin. Lines show
// motion or structure; solid shapes (see `ink`) are ink.
const ink = (shape: string) => `<g fill="currentColor" stroke="none">${shape}</g>`;

// Download arrow and file transfer tray.
const saveArrow = `<path d="M18 14.5v6.75M15 18.25l3 3 3-3"/>`;
const tray = `<path d="M3.5 15.5v3a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-3"/>`;

const icons = {
    // Tools
    "drop": ink(`<path d="M12 2.25c2.4 2.9 4.75 5.6 4.75 8.5a4.75 4.75 0 0 1-9.5 0c0-2.9 2.35-5.6 4.75-8.5z"/>`)
        + `<path d="M5.6 14.6c-1.6.7-2.6 1.65-2.6 2.65 0 2.2 4 4 9 4s9-1.8 9-4c0-1-1-1.95-2.6-2.65"/>`,
    "spatter": ink(`<circle cx="9.25" cy="9" r="4.25"/><circle cx="16.25" cy="15.25" r="3"/><circle cx="8" cy="18.25" r="2"/><circle cx="17.25" cy="6" r="1.75"/><circle cx="20.75" cy="10" r="1"/><circle cx="3.75" cy="15" r="1"/><circle cx="12.75" cy="20.75" r="1"/>`),
    "line-tine": `<path d="M3 3.5h18M5.5 3.5v17M12 3.5v17M18.5 3.5v17M3.6 18.6l1.9 1.9 1.9-1.9M10.1 18.6l1.9 1.9 1.9-1.9M16.6 18.6l1.9 1.9 1.9-1.9"/>`,
    "wavy-tine": `<path d="M3 3.5h18M5.5 3.5c0 1.3 1.5 1.3 1.5 2.75s-3 2.25-3 4 3 2.25 3 4-1.5 1.4-1.5 2.75v3.5M12 3.5c0 1.3 1.5 1.3 1.5 2.75s-3 2.25-3 4 3 2.25 3 4-1.5 1.4-1.5 2.75v3.5M18.5 3.5c0 1.3 1.5 1.3 1.5 2.75s-3 2.25-3 4 3 2.25 3 4-1.5 1.4-1.5 2.75v3.5M3.6 18.6l1.9 1.9 1.9-1.9M10.1 18.6l1.9 1.9 1.9-1.9M16.6 18.6l1.9 1.9 1.9-1.9"/>`,
    "circular-tine": `<path d="M20.75 12a8.75 8.75 0 1 1-2.56-6.19L20.75 8.25M20.75 4v4.25H16.5"/><circle cx="12" cy="12" r="3.9"/>`
        + ink(`<circle cx="12" cy="12" r="1.25"/>`),
    "stylus": `<path d="M3 21l8-11 3 3L3 21Zm8-11 6.5-7a2.5 2.5 0 0 1 3.5 3.5L14 13m-4-4 5 5"/>`,
    "vortex": `<path d="M13 11.75a2 2 0 0 1 4 0a4 4 0 0 1-8 0a6 6 0 0 1 12 0a8 8 0 0 1-16 0V7.5M2.75 9.75L5 7.5l2.25 2.25"/>`,

    "palette": `<path d="M12 3a9 9 0 1 0 0 18c2 0 2.7-1.3 2-3-1-2 .6-3 2.4-3H18c4.9 0 4.1-12-6-12Z"/>`
        + ink(`<circle cx="7" cy="12" r="1.3"/><circle cx="10" cy="8" r="1.3"/><circle cx="15" cy="8.5" r="1.3"/>`),

    // Composition
    "undo": `<path d="M8 4L3.5 8.5 8 13M3.5 8.5h11a5.75 5.75 0 0 1 0 11.5H9"/>`,
    "redo": `<path d="M16 4l4.5 4.5L16 13M20.5 8.5h-11a5.75 5.75 0 0 0 0 11.5H15"/>`,
    "clear": `<path d="M3.5 6.25h17M8.75 6.25V4.5a1.5 1.5 0 0 1 1.5-1.5h3.5a1.5 1.5 0 0 1 1.5 1.5v1.75M5.5 6.25l.9 12.9a2 2 0 0 0 2 1.85h7.2a2 2 0 0 0 2-1.85l.9-12.9M10 10.5v6M14 10.5v6"/>`,

    // View
    // Like iron filings lined up along the force field.
    "field": `<path d="M3.52 6.76l2.96 -3.52M9.84 5.79l4.32 -1.57M16.73 4.60l4.53 0.80M3.01 13.15l3.98 -2.30M9.70 12.00l4.60 0.00M17.01 10.85l3.98 2.30M2.73 19.40l4.53 -0.80M9.84 18.21l4.32 1.57M17.52 17.24l2.96 3.52"/>`,
    "fullscreen": `<path d="M3.5 8.5v-3a2 2 0 0 1 2-2h3M15.5 3.5h3a2 2 0 0 1 2 2v3M20.5 15.5v3a2 2 0 0 1-2 2h-3M8.5 20.5h-3a2 2 0 0 1-2-2v-3"/>`,
    "chip": `<rect x="5.5" y="5.5" width="13" height="13" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx=".5"/><path d="M9 5.5V2.75M15 5.5V2.75M9 21.25V18.5M15 21.25V18.5M5.5 9H2.75M5.5 15H2.75M21.25 9H18.5M21.25 15H18.5"/>`,

    // Export
    "save-image": `<path d="M11.5 20.5h-6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v6M3.5 16l3.6-3.6a2 2 0 0 1 2.8 0l3.6 3.6"/><circle cx="14.75" cy="8.5" r="1.5"/>${saveArrow}`,
    "files": `<path d="M3 18.5V5a1.5 1.5 0 0 1 1.5-1.5h5L12 6h7.5A1.5 1.5 0 0 1 21 7.5V10H6l-3 8.5a1.5 1.5 0 0 0 1.5 2H19l3-10.5h-1"/>`,


    // Scripting and help
    "code": `<path d="M7 7l-5 5 5 5M17 7l5 5-5 5M13.75 4.5l-3.5 15"/>`,
    "help": `<circle cx="12" cy="12" r="9"/><path d="M9.25 9.5a2.75 2.75 0 1 1 4.2 2.35c-.95.6-1.45 1.1-1.45 2.15"/>${ink(`<circle cx="12" cy="17" r="1"/>`)}`,
    "play": `<path d="M6.5 5.2v13.6a1 1 0 0 0 1.5.86l11.6-6.8a1 1 0 0 0 0-1.72L8 4.34a1 1 0 0 0-1.5.86z"/>`,
    "upload": `<path d="M12 15.5v-12M7.5 8L12 3.5 16.5 8"/>${tray}`,
    "download": `<path d="M12 3.5v12M7.5 11l4.5 4.5 4.5-4.5"/>${tray}`,
    "link": `<path d="M10 14a4.5 4.5 0 0 0 6.6.3l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.5 1.5M14 10a4.5 4.5 0 0 0-6.6-.3l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.5-1.5"/>`,
    "examples": `<path d="M3 4h8v16H3zM7 4v16M13.6 4.7l3.7-1L21.5 19l-3.7 1z"/>`,
    "book": `<path d="M12 6.5C10.4 5.1 8 4.5 3 4.5v14c5 0 7.4.6 9 2 1.6-1.4 4-2 9-2v-14c-5 0-7.4.6-9 2zM12 6.5v14"/>`,
    "close": `<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/>`,
};

export type IconName = keyof typeof icons;

// <marbling-icon name="drop">. Purely decorative: the enclosing control
// carries the accessible name. Presentation lives in SVG attributes rather
// than the page stylesheet so icons also work inside Lit shadow roots.
class MarblingIcon extends HTMLElement {
    static observedAttributes = ["name"];

    // The SVG has to live in a shadow root: Lit locates a template's dynamic
    // parts by counting nodes, so adding light DOM children while it clones a
    // template containing an icon would misplace everything after the icon.
    private readonly root = this.attachShadow({mode: "open"});

    connectedCallback() {
        this.setAttribute("aria-hidden", "true");
    }

    attributeChangedCallback(_attribute: string, _old: string | null, name: string | null) {
        const body = icons[name as IconName];
        if (body == null) {
            console.warn(`Unknown icon "${name}"`);
        }
        this.root.innerHTML = `<svg viewBox="0 0 24 24" width="100%" height="100%" style="display:block" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body ?? ""}</svg>`;
    }
}

customElements.define("marbling-icon", MarblingIcon);
