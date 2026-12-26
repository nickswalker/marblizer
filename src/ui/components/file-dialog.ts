import {t, translate, language} from "../../i18n.js";
import {css, html, nothing} from "lit";
import {parseProject, Project, serializeProject} from "../../composition_storage.js";
import Color from "../../models/color.js";
import {encodeOperations, resolveBaseColor} from "../../renderer/gpu/op_buffer.js";
import type {ExportOptions, ExportJob, ExportResult, Format} from "../../renderer/export_options.js";
import {downloadBlob, downloadText} from "../../util/download.js";
import type {MarblingRendererDelegate} from "../ui.js";
import Overlay from "./overlay.js";

const sizes = {
    screen: "Current resolution", double: "2× resolution", four: "4K · 4096 px", eight: "8K · 8192 px",
    a4: "A4 · 300 dpi", a3: "A3 · 300 dpi", letter: "Letter · 300 dpi", custom: "Custom",
};
type Size = keyof typeof sizes;
const sheets: Partial<Record<Size, [number, number]>> = {
    a4: [2480, 3508], a3: [3508, 4961], letter: [2550, 3300],
};

export default class FileDialog extends Overlay {
    private controller!: MarblingRendererDelegate;
    private project!: Project;
    private source!: [number, number];
    private name?: string;
    private preset: Size = "screen";
    private locked = true;
    private settings: ExportOptions = {
        width: 0, height: 0, format: "png", fit: "contain", transparent: false,
        samples: 1, paper: false, pigment: false, print: false, detail: "compact",
    };
    private worker?: Worker;
    private timer?: number;
    private preview?: string;
    private result?: Blob;
    private busy = false;
    private progress = 0;
    private error = "";

    static styles = [Overlay.styles, css`
        .pane { color-scheme: dark; background: #232528f5; }
        .body { font-size: 14px; }
        .project, .actions, .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
        .project { padding: 4px 0 16px; border-bottom: 1px solid #fff2; }
        .project input { flex: 1; min-width: 110px; width: 130px; }
        .layout { display: grid; grid-template-columns: 1fr 1fr; align-items: start; gap: 20px; margin: 18px 0; }
        fieldset { min-width: 0; border: 0; margin: 0; padding: 0; display: grid; gap: 10px; }
        button, input, select { font: inherit; color: inherit; border: 1px solid #ffffff3d; background: #33373b;
            border-radius: 5px; padding: 7px 10px; box-sizing: border-box; max-width: 100%; }
        input:not([type=checkbox]), select { background: #171a1c; min-width: 0; }
        input[type=checkbox] { accent-color: var(--color-accent); margin: 0; }
        label { display: flex; align-items: center; gap: 7px; }
        label:has(select) { justify-content: space-between; }
        select { max-width: 70%; }
        button, select { cursor: pointer; }
        button:enabled:is(:hover,:focus-visible) { border-color: #a3d9e6; }
        button.primary { background: #216575; border-color: #549bac; }
        button:disabled { opacity: .55; cursor: default; }
        .row label { flex: 1; min-width: 0; }
        .row input { width: 100%; }
        .sheet { height: 225px; display: grid; place-items: center; background: #16181a; border-radius: 6px; padding: 12px; }
        img { max-width: 100%; max-height: 225px; object-fit: contain;
            background: repeating-conic-gradient(#555 0 25%, #444 0 50%) 0 0 / 16px 16px; }
        .meta { text-align: center; margin-top: 8px; font-variant-numeric: tabular-nums; }
        .actions { justify-content: flex-end; }
        progress { flex: 1; min-width: 0; accent-color: var(--color-accent); }
        .error { color: #ffc6ae; }
        small { display: block; opacity: .78; font-size: 13px; }
        @media (max-width: 620px) {
            .layout { grid-template-columns: 1fr; gap: 12px; margin: 12px 0; }
            .sheet { height: 120px; }
            img { max-height: 120px; }
            .project input { flex-basis: 100%; }
            .project button { flex: 1; }
        }
    `];

    protected heading() { return t("Save & export"); }

    present(controller: MarblingRendererDelegate) {
        this.controller = controller;
        this.project = controller.project();
        this.source = [this.project.size.x, this.project.size.y];
        this.resize(this.preset);
        this.show();
    }

    private resize(preset: Size) {
        this.preset = preset;
        const [w,h] = this.source;
        const sheet = sheets[preset];
        this.settings.print = !!sheet;
        if (sheet) {
            [this.settings.width, this.settings.height] = w > h ? [sheet[1], sheet[0]] : sheet;
        } else if (preset !== "custom" || !this.settings.width) {
            const factor = preset === "four" || preset === "eight"
                ? (preset === "four" ? 4096 : 8192) / Math.max(w,h)
                : window.devicePixelRatio * (preset === "double" ? 2 : 1);
            this.settings.width = Math.max(1, Math.round(w*factor));
            this.settings.height = Math.max(1, Math.round(h*factor));
        }
        this.changed();
    }

    private dimension(key: "width" | "height", value: number) {
        this.settings[key] = value;
        if (this.locked) {
            const ratio = this.source[0]/this.source[1];
            if (key === "width") this.settings.height = Math.max(1, Math.round(value/ratio));
            else this.settings.width = Math.max(1, Math.round(value*ratio));
        }
        this.changed();
    }

    private get stem() {
        return (this.name ?? t("Untitled")).trim().replace(/[^\p{L}\p{N} ._-]/gu, "-") || "marblizer";
    }

    private saveProject() {
        try {
            downloadText(this.stem + ".marblizer.json", serializeProject(this.project), "application/json");
        } catch (error) { this.fail(error); }
    }

    private async readFile(input: HTMLInputElement) {
        const file = input.files?.[0];
        input.value = "";
        if (!file) return;
        try {
            const project = parseProject(await file.text());
            if (!this.open) return;
            if (this.project.operations.length && !confirm(t("Replace the current drawing and its undo history? Save a project first to keep it."))) return;
            this.controller.restore(project);
            this.name = file.name.replace(/(\.marblizer)?\.json$/i, "");
            this.hide();
        } catch (error) { this.fail(t("Could not open project. ") + (error instanceof Error ? translate(error.message) : error)); }
    }

    private stop() {
        window.clearTimeout(this.timer);
        this.worker?.terminate();
        this.worker = undefined;
        this.busy = false;
        this.requestUpdate();
    }

    protected willDismiss() {
        this.stop();
        if (this.preview) URL.revokeObjectURL(this.preview);
        this.preview = undefined;
        this.result = undefined;
    }

    private fail(error: unknown) {
        this.stop();
        this.error = error instanceof Error ? translate(error.message) : String(error);
    }

    private get invalidSize() {
        const {width, height} = this.settings;
        return ![width, height].every(n => Number.isSafeInteger(n) && n > 0 && n <= 32768) || width*height > 67108864;
    }

    private changed() {
        this.stop();
        this.result = undefined;
        this.error = "";
        if (this.preview) URL.revokeObjectURL(this.preview);
        this.preview = undefined;
        if (this.invalidSize) {
            this.error = t("Use whole pixels, up to 32,768 per side and 64 megapixels total.");
            return;
        }
        this.timer = window.setTimeout(() => this.renderFile(true), 120);
    }

    private renderFile(preview: boolean) {
        this.stop();
        this.error = "";
        this.busy = !preview;
        this.progress = 0;
        const options = {...this.settings};
        if (preview) {
            const factor = Math.min(1, 600 / Math.max(options.width, options.height));
            options.width = Math.max(1, Math.round(options.width*factor));
            options.height = Math.max(1, Math.round(options.height*factor));
            options.format = "png";
            options.print = false;
            options.samples = 1;
        }
        try {
            const worker = this.worker = new Worker("/dist/renderer/export_worker.js");
            const ops = this.project.operations;
            const c = resolveBaseColor(ops, new Color(220, 210, 210));
            const job: ExportJob = {...encodeOperations(ops), options, source: this.source, base: [c.r,c.g,c.b]};
            worker.onmessage = ({data}: MessageEvent<ExportResult>) => {
                if (this.worker !== worker) return;
                if ("progress" in data) {
                    if (!preview) {
                        this.progress = data.progress;
                        this.requestUpdate();
                    }
                    return;
                }
                this.stop();
                if ("error" in data) this.error = translate(data.error);
                else if (preview) {
                    if (this.preview) URL.revokeObjectURL(this.preview);
                    this.preview = URL.createObjectURL(data.blob);
                } else {
                    this.result = data.blob;
                    if (!this.preview) this.renderFile(true);
                }
            };
            worker.onerror = e => {
                if (this.worker === worker) this.fail(e.message || t("Rendering failed. Try a smaller size."));
            };
            worker.postMessage(job, [job.data.buffer]);
        } catch (error) { this.fail(error); }
    }

    private download() {
        const {width, height, format} = this.settings;
        downloadBlob(`${this.stem}-${width}x${height}.${format === "jpeg" ? "jpg" : format}`, this.result!);
    }

    private check(label: string, key: "transparent" | "paper" | "pigment") {
        return html`<label><input type="checkbox" .checked=${this.settings[key]} @change=${(event: Event) => {
            this.settings[key] = (event.target as HTMLInputElement).checked;
            this.changed();
        }}>${label}</label>`;
    }

    protected content() {
        if (!this.project) return html``;
        const o = this.settings;
        const vector = o.format.startsWith("svg");
        const custom = this.preset === "custom";
        const file = () => this.renderRoot.querySelector<HTMLInputElement>('[type=file]')!;
        return html`
            <div class="project">
                <input aria-label=${t("File name")} .value=${this.name ?? t("Untitled")} placeholder=${t("File name")} @input=${(e: Event) => this.name = (e.target as HTMLInputElement).value}>
                <button ?disabled=${this.busy} @click=${this.saveProject}>${t("Save project")}</button>
                <button ?disabled=${this.busy} @click=${() => file().click()}>${t("Open project")}</button>
                <input hidden type="file" accept=".json,application/json" @change=${() => this.readFile(file())}>
            </div>
            <div class="layout">
                <div>
                    <div class="sheet">${this.preview ? html`<img src=${this.preview} alt=${t("Export preview")}>` : this.error ? t("Preview unavailable") : this.busy ? t("Rendering export…") : t("Preparing preview…")}</div>
                    <div class="meta">${o.width || "–"} × ${o.height || "–"} px${o.print ? " · 300 dpi" : ""}
                        <small>${this.project.operations.length} ${t("operations")} · ${this.source.join(" × ")} ${t("canvas")}</small>
                    </div>
                </div>
                <fieldset ?disabled=${this.busy}>
                    <label>${t("Format")}
                        <select .value=${o.format} @change=${(e: Event) => {
                            o.format = (e.target as HTMLSelectElement).value as Format;
                            if (o.format === "jpeg") o.transparent = false;
                            if (o.format.startsWith("svg")) o.paper = o.pigment = false;
                            this.changed();
                        }}>
                            <option value="png">PNG</option><option value="jpeg">JPEG</option>
                            <option value="svg">SVG</option><option value="svgz">${t("SVGZ · compressed")}</option>
                        </select>
                    </label>
                    <label>${t("Size")}
                        <select @change=${(e: Event) => this.resize((e.target as HTMLSelectElement).value as Size)}>
                            ${(Object.keys(sizes) as Size[]).map(key => html`<option value=${key} ?selected=${key === this.preset}>${translate(sizes[key])}</option>`)}
                        </select>
                    </label>
                    ${custom ? html`
                        <div class="row">${(["width", "height"] as const).map(key => html`
                            <label>${key === "width" ? t("W") : t("H")}<input type="number" min="1" aria-label=${t(key)}
                                .value=${Number.isFinite(o[key]) ? String(o[key]) : ""} @input=${(e: Event) => this.dimension(key, (e.target as HTMLInputElement).valueAsNumber)}></label>`)}
                        </div>
                        <label><input type="checkbox" .checked=${this.locked} @change=${() => {
                            this.locked = !this.locked;
                            this.dimension("width", o.width);
                        }}>${t("Lock aspect ratio")}</label>` : nothing}
                    ${o.print || (custom && !this.locked) ? html`
                        <label>${t("Framing")}<select @change=${(e: Event) => {
                            o.fit = (e.target as HTMLSelectElement).value as ExportOptions["fit"];
                            this.changed();
                        }}>
                            <option value="contain" ?selected=${o.fit === "contain"}>${t("Fit whole canvas")}</option>
                            <option value="cover" ?selected=${o.fit === "cover"}>${t("Fill & crop")}</option>
                        </select></label>` : nothing}
                    ${vector ? html`
                        <label>${t("Paths")}<select @change=${(e: Event) => {
                            o.detail = (e.target as HTMLSelectElement).value as ExportOptions["detail"];
                            this.changed();
                        }}>
                            <option value="compact" ?selected=${o.detail === "compact"}>${t("Compact curves")}</option>
                            <option value="full" ?selected=${o.detail === "full"}>${t("All points")}</option>
                        </select></label>` : html`
                        <label>${t("Quality")}<select @change=${(e: Event) => {
                            o.samples = (e.target as HTMLSelectElement).value === "4" ? 4 : 1;
                            this.changed();
                        }}>
                            <option value="1" ?selected=${o.samples === 1}>${t("Standard")}</option>
                            <option value="4" ?selected=${o.samples === 4}>${t("4× sampling")}</option>
                        </select></label>`}
                    ${o.format !== "jpeg" ? this.check(t("Transparent background"), "transparent") : nothing}
                    ${vector ? html`<small>${t("Vector exports keep editable paths. Paper and pigment finishes are available in PNG and JPEG.")}</small>` :
                        html`${this.check(t("Paper fibers"), "paper")}${this.check(t("Pigment grain"), "pigment")}`}
                </fieldset>
            </div>
            ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing}
            <div class="actions" aria-live="polite">
                ${this.busy ? html`<progress aria-label=${t("Export progress")} .value=${this.progress}></progress>
                    ${Math.round(this.progress*100)}% <button @click=${this.changed}>${t("Cancel")}</button>` :
                this.result ? html`<small>${(this.result.size/1024).toLocaleString(language,{maximumFractionDigits: 1})} KB</small>
                    <button class="primary" @click=${this.download}>${t("Download {value}", o.format.toUpperCase())}</button>` :
                html`<button class="primary" ?disabled=${this.invalidSize} @click=${() => this.renderFile(false)}>${t("Prepare {value}", o.format.toUpperCase())}</button>`}
            </div>
        `;
    }
}
customElements.define("marbling-file-dialog", FileDialog);
