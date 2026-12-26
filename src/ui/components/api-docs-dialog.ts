import {t, translate, language} from "../../i18n.js";
import {ebruSets} from "../../models/pigments.js";
import {css, html, TemplateResult} from "lit";
import Overlay from "./overlay.js";
import {colorSets} from "../../models/color.js";

interface ApiEntry {
    signature: string;
    description: string;
}

interface ApiSection {
    title: string;
    entries: ApiEntry[];
}

const globals: ApiSection[] = [
    {
        title: "Vec2",
        entries: [
            {signature: "new Vec2(x, y)", description: "A point or direction in CSS pixels. The origin is at top left, with x increasing right and y down."},
            {signature: "v.add(u), v.sub(u), v.scale(k), v.perp(), v.norm()", description: "Return new vectors. perp rotates a quarter turn and norm gives a unit vector for nonzero v."},
            {signature: "v.x, v.y, v.length(), v.angle(), v.dot(u)", description: "Coordinates, magnitude, angle in radians and dot product."},
        ],
    },
    {
        title: "Color",
        entries: [
            {signature: "new Color(r, g, b, a = 1.0)", description: "Use integer RGB channels from 0 to 255. Alpha (0–1) is stored on Color, but marbling operations paint opaque ink."},
            {signature: "color.toHexString(), color.toRGBString()", description: "Format a color as #rrggbb or rgb(r, g, b)."},
            {signature: "Color.withHex(hex)", description: "Parses a #rrggbb (or rrggbb) string into a Color, or null if it doesn't match."},
            {signature: "Color.withRGB(\"rgb(r, g, b)\")", description: "Parses an rgb(...) string into a Color, or null if it doesn't match."},
        ],
    },
    {
        title: "colorSets",
        entries: [
            {signature: "colorSets", description: "Built-in palettes of Color objects. For example, colorSets[0][2] selects the third color in the first row."},
        ],
    },
    {
        title: "InkDropOperation",
        entries: [
            {signature: "new InkDropOperation(position, radius, color, displacing = true)", description: "Deposits a disc of ink at position, pushing the existing field outward unless displacing is false."},
        ],
    },
    {
        title: "ScatterOperation",
        entries: [
            {signature: "new ScatterOperation([{center, radius, color}, …])", description: "Paint discs in order without displacing ink. Each center is a Vec2, radius is positive and color is a Color. One undo removes the entire group. Read the discs via .drops."},
        ],
    },
    {
        title: "LineTine",
        entries: [
            {signature: "new LineTine(origin, direction, numTines, spacing, reach = 4000)", description: "Drag from origin by a nonzero Vec2, not an endpoint. Length controls strength. numTines counts teeth on each side of the central tooth, spacing sets their separation. Positive reach controls how far the effect extends past the ends."},
        ],
    },
    {
        title: "WavyLineTine",
        entries: [
            {signature: "new WavyLineTine(origin, direction, numTines, spacing, reach = 4000, wave = {})", description: "Drag by a nonzero Vec2 to ripple ink sideways. Reach controls falloff as above. Set wave.wavelength (default 400 pixels), wave.amplitude (default 10 plus one tenth of drag length) and wave.phase (default 0 radians). numTines and spacing are accepted but do not shape the wave."},
        ],
    },
    {
        title: "CircularLineTine",
        entries: [
            {signature: "new CircularLineTine(origin, radius, numTines, interval, counterClockwise = false)", description: "Sweep around origin at radius, with numTines additional rings on each side separated by interval. Use 0 tines and a positive interval for one circle."},
        ],
    },
    {
        title: "StylusStroke",
        entries: [
            {signature: "new StylusStroke(points, radius = 48, strength = 90, sharpness = 4, pressures?)", description: "Pull existing ink along a path of two or more Vec2 points. Radius is in pixels, strength is a percentage (up to 150), and sharpness ranges from 0 to 10. Optional pressures are numbers from 0 to 1, one per point."},
        ],
    },
    {
        title: "Vortex",
        entries: [
            {signature: "new Vortex(origin, radius, counterclockwise = false)", description: "Swirls the field around origin into a spiral."},
        ],
    },
    {
        title: "ChangeBaseColorOperation",
        entries: [
            {signature: "new ChangeBaseColorOperation(color)", description: "Sets the paper color beneath the ink."},
        ],
    },
];

const context: ApiSection = {
    title: "Script context (this)",
    entries: [
        {signature: "this.canvasWidth, this.canvasHeight", description: "The current canvas size in CSS pixels."},
        {signature: "this.history", description: "A shallow copy of the history at the start of the run, oldest first. Treat the operations as read-only. Use instanceof to filter by operation type."},
        {signature: "this.foregroundColor, this.backgroundColor", description: "The colors selected in the Ink and Paper swatches, respectively."},
        {signature: "await this.colorAt(point)", description: "Samples the committed canvas before this script’s operations are applied. Returns a Color at a Vec2 point, or null if it's outside the canvas."},
        {signature: "await this.colorsAt(points)", description: "Reads back the rendered Color at each point in an array of Vec2s in a single round trip, useful for sampling a region."},
    ],
};

export default class ApiDocsDialog extends Overlay {
    static styles = [
        Overlay.styles,
        css`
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

            .entry {
                display: flex;
                flex-direction: column;
                gap: 2px;
                padding: var(--space-sm, 8px) 0;
                border-top: 1px solid rgba(255, 255, 255, 0.12);
            }

            code { overflow-wrap: anywhere; }

            .signature {
                overflow-wrap: anywhere;
                font-family: monospace;
                font-weight: 600;
            }

            .desc {
                opacity: 0.9;
            }

            .palette-list {
                display: flex;
                flex-direction: column;
                gap: var(--space-xs, 4px);
            }

            .palette-row {
                display: flex;
                align-items: center;
                gap: var(--space-sm, 8px);
            }

            .palette-index {
                font-family: monospace;
                font-size: 0.85em;
                opacity: 0.7;
                width: 6.5em;
                flex: none;
            }

            .palette-swatches {
                display: flex;
                gap: 2px;
            }

            .swatch {
                width: 18px;
                height: 18px;
                border-radius: 2px;
                border: 1px solid rgba(255, 255, 255, 0.25);
                display: inline-block;
            }
        `,
    ];

    protected heading(): string {
        return t("Scripting API");
    }

    private renderSection(section: ApiSection): TemplateResult {
        return html`
            <h2>${section.title === "Script context (this)" ? t("Script context (this)") : section.title}</h2>
            <ul>
                ${section.entries.map((entry) => html`
                    <li class="entry">
                        <span class="signature">${entry.signature}</span>
                        <span class="desc">${translate(entry.description)}</span>
                    </li>
                `)}
            </ul>
        `;
    }

    private renderColorSets(): TemplateResult {
        return html`
            <div class="palette-list">
                ${colorSets.map((palette, i) => html`
                    <div class="palette-row">
                        <span class="palette-index">colorSets[${i}]</span>
                        <div class="palette-swatches">
                            ${palette.map((c) => html`
                                <span class="swatch" style="background-color: ${c.toRGBString()}"></span>
                            `)}
                        </div>
                        <span>${ebruSets[i-4]?.[language === "tr" ? "turkish" : "name"] ?? ""}</span>
                    </div>
                `)}
            </div>
        `;
    }

    protected content(): TemplateResult {
        return html`
            <p>
                ${language === "tr" ? html`
                Buraya JavaScript yazın. <code>await</code> kullanabilirsiniz. İşlemleri sırayla eklemek için
                bir dizi döndürün. Değişiklik yapmamak için <code>return []</code> kullanın.
                Her işlem ayrı ayrı geri alınır. Yalnızca güvendiğiniz betikleri çalıştırın.
                ` : html`
                Write JavaScript here. You can use <code>await</code>. Return an array
                of operations to append in order, or <code>return []</code> for no change.
                Each operation is one undo step. Only run scripts you trust.
                `}
            </p>
            <p>
                <code>const p = new Vec2(this.canvasWidth / 2, this.canvasHeight / 2);<br>
                return [new InkDropOperation(p, 50, this.foregroundColor)];</code>
            </p>
            ${this.renderSection(context)}
            ${globals.map((section) => html`
                ${this.renderSection(section)}
                ${section.title === "colorSets" ? this.renderColorSets() : ""}
            `)}
        `;
    }
}

customElements.define("marbling-api-docs-dialog", ApiDocsDialog);
