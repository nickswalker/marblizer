import {t, translate, language, setLanguage} from "../../i18n.js";
import {css, html, TemplateResult} from "lit";
import Overlay from "./overlay.js";
import {Tool} from "../tools.js";
import type {IconName} from "../icons.js";
import {toolKeys} from "../keyboard.js";
import {Shortcut, shortcutSections} from "../shortcuts.js";

interface ToolHelp {
    tool: Tool;
    name: string;
    description: string;
    icon: IconName;
}

const tools: ToolHelp[] = [
    {tool: Tool.Drop, name: "Ink drop", icon: "drop", description: "Click to drop a disc of ink. It pushes the existing ink outward, the way a real drop spreads on water. Hold Shift to lay ink down without displacing what's underneath."},
    {tool: Tool.Spatter, name: "Spatter", icon: "spatter", description: "Press and drag to fling a scatter of small droplets across the surface."},
    {tool: Tool.TineLine, name: "Line tine", icon: "line-tine", description: "Drag to rake a straight comb through the ink, dragging the pattern along with it."},
    {tool: Tool.WavyLine, name: "Wavy tine", icon: "wavy-tine", description: "Like the line tine, but the rake follows a wave for a rippled comb."},
    {tool: Tool.CircularTine, name: "Circular tine", icon: "circular-tine", description: "Drag out from a center point to rake the ink around a circle. Drag above center to spin one way, below for the other — arrows on the cursor show which."},
    {tool: Tool.Stylus, name: "Stylus", icon: "stylus", description: "Drag from inside a drop to pull out a petal. Radius sets the affected area, strength controls the pull, and sharpness narrows the tip. A lighter pen touch reduces strength. Each drag undoes as one stroke."},
    {tool: Tool.Vortex, name: "Vortex", icon: "vortex", description: "Drag to swirl the ink around a point into a spiral. Drag above center to spin one way, below for the other — arrows on the cursor show which."},
];

function keyFor(tool: Tool): string | undefined {
    return toolKeys[tool];
}

export default class HelpDialog extends Overlay {
    static styles = [
        Overlay.styles,
        css`
            .language {
                display: inline-flex;
                align-items: center;
                gap: var(--space-sm, 8px);
                margin-bottom: var(--space-md, 12px);
            }

            select {
                font: inherit;
                color: inherit;
                color-scheme: dark;
                background: #171a1c;
                border: 1px solid #ffffff3d;
                border-radius: 5px;
                padding: 4px 8px;
                cursor: pointer;
            }

            p {
                margin: 0 0 var(--space-md, 12px);
            }

            h2 {
                margin: var(--space-lg, 24px) 0 var(--space-sm, 8px);
                font-size: 1.15em;
            }

            ul {
                margin: 0;
                padding: 0;
                list-style: none;
            }

            .tool {
                display: flex;
                gap: var(--space-md, 12px);
                padding: var(--space-sm, 8px) 0;
                border-top: 1px solid rgba(255, 255, 255, 0.12);
            }

            .tool .name {
                flex: 0 0 11em;
                display: flex;
                align-items: center;
                gap: var(--space-sm, 8px);
                font-weight: 600;
            }

            .tool .name marbling-icon {
                width: 1.6em;
                height: 1.6em;
                flex: none;
            }

            h2 marbling-icon {
                display: inline-block;
                width: 1em;
                height: 1em;
                vertical-align: -0.15em;
                margin-right: var(--space-sm, 8px);
            }

            /* Narrow screens: the name/description columns get too cramped
               side by side, so each entry collapses into a single paragraph
               — bold name (with icon) leading straight into the description
               text, shortcut key hidden since it doesn't apply on touch. */
            @media (max-width: 600px) {
                .tool {
                    display: block;
                }

                .tool .name {
                    display: inline-flex;
                    margin-right: var(--space-sm, 8px);
                }

                .tool .name kbd {
                    display: none;
                }

                .tool .desc {
                    display: inline;
                }
            }

            kbd {
                display: inline-block;
                min-width: 1em;
                margin-left: var(--space-sm, 8px);
                padding: 1px 7px;
                font-family: var(--font-ui, sans-serif);
                font-size: 0.8em;
                color: #333;
                background: linear-gradient(#fbfbfb, #e7e7e7);
                border: 1px solid #bbb;
                border-radius: 3px;
                box-shadow: inset 0 1px 0 #fff, 0 1px 0 #bbb;
            }

            .desc {
                flex: 1;
                opacity: 0.9;
            }

            .shortcut-grid {
                columns: 2;
                column-gap: var(--space-lg, 24px);
            }

            @media (max-width: 600px) {
                .shortcut-grid {
                    columns: 1;
                }
            }

            section {
                break-inside: avoid;
                margin-bottom: var(--space-md, 12px);
            }

            .shortcut {
                display: flex;
                align-items: baseline;
                gap: var(--space-md, 12px);
                padding: 3px 0;
            }

            .keys {
                flex: none;
                white-space: nowrap;
            }

            .about {
                font-size: 0.92em;
                opacity: 0.82;
            }

            a {
                color: var(--color-accent, rgb(72, 151, 170));
            }
        `,
    ];

    protected heading(): string {
        return "Marblizer";
    }

    private renderKeys(shortcut: Shortcut): TemplateResult {
        const sep = shortcut.sep ?? " + ";
        return html`<span class="keys">${shortcut.keys.map((key, i) => html`${i > 0 ? sep : ""}<kbd>${key}</kbd>`)}</span>`;
    }

    protected content(): TemplateResult {
        return html`
            <label class="language">${language === "tr" ? "Dil / Language" : "Language / Dil"}
                <select .value=${language} @change=${(event: Event) => {
                    setLanguage((event.target as HTMLSelectElement).value === "tr" ? "tr" : "en");
                    this.requestUpdate();
                }}>
                    <option lang="en" value="en">English</option>
                    <option lang="tr" value="tr">Türkçe</option>
                </select>
            </label>
            <p>${t("Marbling is the art of floating ink on a liquid surface, raking it into patterns, and lifting the result onto paper. Marblizer simulates that surface so you can play with the same tools.")}</p>

            <h2>${t("Tools")}</h2>
            <p>${t("Pick a tool from the palette on the right, then work on the canvas.")}</p>
            <ul>
                ${tools.map((tool) => {
                    const key = keyFor(tool.tool);
                    return html`
                        <li class="tool">
                            <div class="name">
                                <marbling-icon name="${tool.icon}"></marbling-icon>
                                ${translate(tool.name)}${key ? html`<kbd>${key.toUpperCase()}</kbd>` : ""}
                            </div>
                            <div class="desc">${translate(tool.description)}</div>
                        </li>
                    `;
                })}
            </ul>

            <h2>${t("Tuning a tool")}</h2>
            <p>${t("Picking a tool with adjustable parameters opens a popover with +/- buttons for its primary and secondary values (such as drop size or comb spacing). Scrolling the mouse wheel is a shortcut for the primary parameter, and Shift + scroll for the secondary; the arrow keys do the same thing.")}</p>

            <h2>${t("Color")}</h2>
            <p>${t("Choose Ink with the circle to set the color of your next drops. Choose Paper with the folded sheet to change the color beneath the ink. Paper changes can be undone. The five small swatches select recent ink colors.")}</p>

            <h2><marbling-icon name="code"></marbling-icon> ${t("Scripting")}</h2>
            <p>${t("Open the script editor to drive operations with a small JavaScript API, then share a composition as a URL straight from the editor.")}</p>

            <h2>${t("Palettes")}</h2>
            <p>${t("Open the palette button beside the swatches to choose a set or a single ink or paper color. Select Ebru paper or Ebru water before choosing a set to use its matching paper color.")}</p>

            <h2>${t("Saving")}</h2>
            <p>${t("Quick PNG downloads the current image. The folder button opens Save & export. Save a project to keep editing later, or open a .marblizer.json file to restore its colors and drawing history. Export a PNG or JPEG for printing, or an SVG for editable paths. Paper and pigment finishes apply only to raster exports.")}</p>

            <h2>${t("Rendering backend")}</h2>
            <p>${t("Marblizer can draw the simulation two ways. The vector renderer works in every browser; the GPU (WebGPU) renderer, available on supported browsers and devices, stays fast and sharp even with very long, complex compositions. Both show a live preview of a tool's effect while you drag and produce the same final image; if a GPU/Vec switch appears in the options pane, use it to swap backends at any time without losing your work.")}</p>

            <h2>${t("Install as an app")}</h2>
            <p>${t("Marblizer can be installed for a faster, full-screen experience with its own icon.")}</p>
            <ul>
                <li class="tool">
                    <div class="name">iOS</div>
                    <div class="desc">${t("In Safari, tap the Share icon, then \"Add to Home Screen\".")}</div>
                </li>
                <li class="tool">
                    <div class="name">Android</div>
                    <div class="desc">${t("In Chrome, tap the ⋮ menu, then \"Install app\" (or \"Add to Home screen\").")}</div>
                </li>
                <li class="tool">
                    <div class="name">macOS / Windows</div>
                    <div class="desc">${t("In Chrome or Edge, click the install icon in the address bar, or open the menu and choose \"Install Marblizer…\".")}</div>
                </li>
            </ul>

            <h2>${t("Keyboard shortcuts")}</h2>
            <div class="shortcut-grid">
                ${shortcutSections.map((section) => html`
                    <section>
                        <h2>${translate(section.title)}</h2>
                        <ul>
                            ${section.shortcuts.map((shortcut) => html`
                                <li class="shortcut">
                                    ${this.renderKeys(shortcut)}
                                    <span class="desc">${translate(shortcut.def)}</span>
                                </li>
                            `)}
                        </ul>
                    </section>
                `)}
            </div>

            <h2>${t("About")}</h2>
            <p class="about">
                ${language === "tr" ? html`
                Marblizer’ı <a href="https://nickwalker.us/" target="_blank" rel="noopener">Nick Walker</a> geliştirdi.
                Dünyanın dört bir yanından ziyaretçiler her yıl binlerce kez kullanıyor.
                Kaynak kodu <a href="https://github.com/nickswalker/marblizer" target="_blank" rel="noopener">GitHub</a>’da.
                ` : html`
                Marblizer was made by
                <a href="https://nickwalker.us/" target="_blank" rel="noopener">Nick Walker</a>.
                It is used thousands of times each year by visitors from across the world.
                The source code is on
                <a href="https://github.com/nickswalker/marblizer" target="_blank" rel="noopener">GitHub</a>.
                `}
            </p>
        `;
    }
}

customElements.define("marbling-help-dialog", HelpDialog);
