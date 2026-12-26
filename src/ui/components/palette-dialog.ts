import {t, translate, language} from "../../i18n.js";
import {css, html} from "lit";
import {colorSets} from "../../models/color.js";
import {ebruSets, pigments} from "../../models/pigments.js";
import Overlay from "./overlay.js";
import type ColorPane from "../panes/colorpane.js";

const original = ["Marblizer", "Slate", "Terracotta", "Process"];
const sets = colorSets.map((colors, index) => ({
    colors: colors.map(c => c.toHexString()),
    name: ebruSets[index-4]?.name ?? original[index],
    ground: ebruSets[index-4],
}));

export default class PaletteDialog extends Overlay {
    private pane!: ColorPane;
    private ground = "keep";
    private target = "ink";

    static styles = [Overlay.styles, css`
        .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(135px, 100%), 1fr)); gap: 8px; }
        button, select {
            color: inherit; font: inherit; font-size: 14px; background: #ffffff09;
            border: 1px solid #ffffff30; border-radius: 5px; padding: 8px;
            text-align: left; cursor: pointer;
        }
        button:is(:hover, :focus-visible), [aria-pressed=true] { background: #ffffff20; border-color: #80cbdc; }
        label { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 16px 0 10px; }
        select { color-scheme: dark; }
        .strip { display: flex; border-radius: 3px; overflow: hidden; margin-top: 5px; }
        i { display: block; height: 28px; flex: 1; }
        .paint { display: flex; align-items: center; gap: 8px; line-height: 1.2; }
        .paint i { flex: none; width: 24px; height: 24px; border-radius: 50%; box-shadow: inset 0 0 0 1px #ffffff38; }
        small { display: block; opacity: 0.75; margin-top: 3px; }
    `];

    present(pane: ColorPane) {
        this.pane = pane;
        this.requestUpdate();
        this.show();
    }

    protected heading() { return t("Colors & palettes"); }

    protected content() {
        if (!this.pane) return html``;
        const current = this.pane.palette;
        return html`
            <label>${t("Paper color")}
                <select @change=${(e: Event) => this.ground = (e.target as HTMLSelectElement).value}>
                    <option value="keep">${t("Keep current")}</option>
                    <option value="paper">${t("Ebru paper")}</option>
                    <option value="water">${t("Ebru water")}</option>
                </select>
            </label>
            <div class="grid">${sets.map(({colors, name, ground}) => html`
                <button aria-pressed=${colors.every(c => current.recent.includes(c))}
                    @click=${() => {
                        const bg = this.ground === "paper" ? ground?.paper : this.ground === "water" ? ground?.water : undefined;
                        this.pane.choosePalette(colors, bg);
                        this.hide();
                    }}>${language === "tr" && ground ? ground.turkish : translate(name)}
                    <span class="strip">${colors.map(color => html`<i style="background:${color}"></i>`)}</span>
                </button>`)}</div>
            <label>${t("Individual colors")}
                <select @change=${(e: Event) => this.target = (e.target as HTMLSelectElement).value}>
                    <option value="ink">${t("Set ink")}</option>
                    <option value="base">${t("Set paper")}</option>
                </select>
            </label>
            <div class="grid">${Object.keys(pigments).map(id => pigments[id as keyof typeof pigments]).map(({hex, name, turkish}) => html`
                <button class="paint" title=${hex} @click=${() => {
                    this.pane.chooseColor(hex, this.target === "base");
                    this.hide();
                }}>
                    <i style="background:${hex}"></i>
                    <span>${language === "tr" ? turkish : name}</span>
                </button>`)}</div>
            <small>${t("Gall water is an opaque color here.")}</small>
        `;
    }
}
customElements.define("marbling-palette-dialog", PaletteDialog);
