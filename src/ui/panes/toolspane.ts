import {translate, onLanguageChange} from "../../i18n.js";
import {MarblingRendererDelegate} from "../ui.js";
import ToolParameters, {Tool} from "../tools.js";
import {toolKeys} from "../keyboard.js";

export const toolHints: Record<Tool, string> = {
    [Tool.Drop]: "Place a drop of ink and push the surrounding colors outward.",
    [Tool.Spatter]: "Drag to scatter small droplets across the surface.",
    [Tool.TineLine]: "Drag a comb through the ink in a straight line.",
    [Tool.WavyLine]: "Drag a comb through the ink in waves.",
    [Tool.CircularTine]: "Drag from the center to set the radius of a circular comb.",
    [Tool.Stylus]: "Drag through ink to pull it into a point or curve. Pen pressure controls strength.",
    [Tool.Vortex]: "Drag up or down from the center to swirl the ink in opposite directions.",
};

export default class ToolsPane {
    container: HTMLElement;
    toolToButtonMapping: { [key: number]: HTMLElement };
    private toolLabels: Partial<Record<Tool, string>> = {};
    delegate!: MarblingRendererDelegate;
    toolParameters: ToolParameters;

    get toolbar(): HTMLElement {
        const tools = this.container.closest<HTMLElement>("#marbling-tools")!;
        return tools.getClientRects().length ? tools : tools.parentElement!;
    }

    constructor(container: HTMLElement) {
        this.container = container;
        const dropButton = <HTMLElement>container.querySelector(".drop-tool")!;
        const spatterButton = <HTMLElement>container.querySelector(".spatter-tool")!;
        const tineButton = <HTMLElement>container.querySelector(".tine-tool")!;
        const wavyButton = <HTMLElement>container.querySelector(".wavy-tine-tool")!;
        const circularButton = <HTMLElement>container.querySelector(".circular-tine-tool")!;
        const swirlButton = <HTMLElement>container.querySelector(".vortex-tool")!;

        this.toolToButtonMapping = {};
        this.toolToButtonMapping[Tool.Drop] = dropButton;
        this.toolToButtonMapping[Tool.Spatter] = spatterButton;
        this.toolToButtonMapping[Tool.TineLine] = tineButton;
        this.toolToButtonMapping[Tool.WavyLine] = wavyButton;
        this.toolToButtonMapping[Tool.CircularTine] = circularButton;
        this.toolToButtonMapping[Tool.Stylus] = container.querySelector<HTMLElement>(".stylus-tool")!;
        this.toolToButtonMapping[Tool.Vortex] = swirlButton;

        this.toolParameters = new ToolParameters(this.fireEvent.bind(this));

        // Set default tool
        this._currentTool = Tool.Drop;
        for (const key in this.toolToButtonMapping) {
            const button = this.toolToButtonMapping[key];
            const tool = Number(key) as Tool;
            this.toolLabels[tool] = button.title;
            button.setAttribute("aria-pressed", String(tool === this._currentTool));
            button.onclick = this.toolClicked.bind(this);
            this.annotateTooltip(button, toolHints[tool], toolKeys[key]);
        }
        window.addEventListener("resize", this.hideTip);
        container.closest("#toolbar-layout")!.addEventListener("scroll", this.hideTip, true);
        document.addEventListener("toolchange", this.hideTip);
        document.addEventListener("keydown", event => {
            if (event.key === "Escape") this.hideTip();
        });
    }

    private timer?: number;
    private visibleTip?: HTMLElement;

    private hideTip = () => {
        window.clearTimeout(this.timer);
        if (this.visibleTip) this.visibleTip.hidden = true;
        this.visibleTip = undefined;
    };

    annotateTooltip(button: HTMLElement, description: string, shortcut?: string) {
        const label = button.title;
        button.removeAttribute("title");
        const tip = document.createElement("div");
        tip.id = "tool-tip-" + label.toLowerCase().replace(/ +/g, "-");
        tip.className = "tool-tip";
        tip.hidden = true;
        tip.setAttribute("role", "tooltip");
        const heading = document.createElement("strong");
        const title = document.createTextNode("");
        const hint = document.createTextNode("");
        heading.append(title);
        onLanguageChange(() => {
            title.data = translate(label);
            hint.data = translate(description);
            button.setAttribute("aria-label", title.data);
        });
        if (shortcut) {
            const key = shortcut.toUpperCase();
            button.setAttribute("aria-keyshortcuts", key);
            const badge = document.createElement("kbd");
            badge.textContent = key;
            badge.setAttribute("aria-hidden", "true");
            button.append(badge);
            heading.append(badge.cloneNode(true));
        }
        tip.append(heading, hint);
        document.body.append(tip);
        button.setAttribute("aria-describedby", tip.id);

        const show = () => {
            this.hideTip();
            this.visibleTip = tip;
            tip.hidden = false;
            const rect = button.getBoundingClientRect();
            const toolbar = this.toolbar.getBoundingClientRect();
            const panel = document.querySelector("#tool-parameters.open")?.getBoundingClientRect();
            const narrow = window.matchMedia("(max-width: 700px)").matches;
            let x = narrow ? rect.left : toolbar.left - tip.offsetWidth - 8;
            let y = narrow ? toolbar.top - tip.offsetHeight - 8 : rect.top;
            // Keep the settings panel usable even while another tool has focus.
            if (panel && narrow) y = panel.top - tip.offsetHeight - 8;
            if (panel && !narrow && y + tip.offsetHeight > panel.top && y < panel.bottom) {
                y = panel.bottom + 8;
                if (y + tip.offsetHeight > innerHeight - 8) x = panel.left - tip.offsetWidth - 8;
            }
            tip.style.left = Math.max(8, Math.min(x, innerWidth - tip.offsetWidth - 8)) + "px";
            tip.style.top = Math.max(8, Math.min(y, innerHeight - tip.offsetHeight - 8)) + "px";
        };
        button.addEventListener("pointerenter", event => {
            if (event.pointerType === "touch") return;
            this.hideTip();
            this.timer = window.setTimeout(show, 350);
        });
        button.addEventListener("focus", () => {
            if (button.matches(":focus-visible")) show();
        });
        button.addEventListener("pointerleave", this.hideTip);
        button.addEventListener("pointerdown", this.hideTip);
        button.addEventListener("blur", this.hideTip);
    }

    labelFor(tool: Tool): string {
        return translate(this.toolLabels[tool] ?? "");
    }

    // Select a tool and update which button is highlighted. Shared by mouse
    // clicks and keyboard shortcuts so the two stay in sync. reselected marks
    // a click/shortcut for the tool that's already active, which listeners
    // (the parameter popover) use to toggle visibility instead of forcing it
    // open.
    selectTool(tool: Tool, reselected: boolean = false) {
        this.toolToButtonMapping[this._currentTool].setAttribute("aria-pressed", "false");
        this._currentTool = tool;
        this.toolToButtonMapping[tool].setAttribute("aria-pressed", "true");
        this.fireEvent(reselected);
    }

    private _currentTool: Tool;

    get currentTool(): Tool {
        return this._currentTool;
    }

    set currentTool(value: Tool) {
        this.selectTool(value);
    }

    private toolClicked(event: MouseEvent) {
        const target = event.currentTarget;
        for (let key in this.toolToButtonMapping) {
            if (this.toolToButtonMapping[key] == target) {
                const tool = <Tool>parseInt(key);
                this.selectTool(tool, tool === this._currentTool);
                return;
            }
        }
    }

    private fireEvent(reselected: boolean = false) {
        const dict = {
            "currentTool": this.currentTool,
            "parameters": this.toolParameters.forTool(this.currentTool),
            "reselected": reselected,
        };
        const event = new CustomEvent("toolchange", {detail: dict});
        document.dispatchEvent(event);
    }

}
