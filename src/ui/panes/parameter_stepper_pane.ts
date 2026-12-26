import {t, translate, onLanguageChange} from "../../i18n.js";
import ToolParameters, {descriptionFor, guideFor, parameterKeysFor, Tool} from "../tools.js";
import ToolsPane, {toolHints} from "./toolspane.js";

// Most parameters a tool can have at once; bump this if a tool ever needs more.
const MAX_PARAMETER_ROWS = 3;

// Touch/non-keyboard affordance for the parameters that are otherwise only
// reachable via mouse-wheel or arrow keys (drop radius, comb spacing, etc).
// Mirrors increase/decreasePrimary/Secondary on ToolParameters, the same
// methods the wheel/keyboard paths already call.
//
// Rendered as a floating popover anchored to whichever tool button is
// active (rather than a permanently-reserved strip in the toolbar), opening
// away from whichever screen edge the toolbar itself is docked to: beside
// the button for the right-edge desktop column, above it for the
// bottom-edge mobile row. Tools without settings show a gesture hint.
export default class ParameterStepperPane {
    private toolParameters: ToolParameters;
    private toolsPane: ToolsPane;
    private panel: HTMLElement;
    private hint = document.createElement("small");
    private heading = document.createElement("strong");

    private currentTool: Tool = Tool.Drop;
    private isOpen = false;
    private readonly nativePopover = "showPopover" in HTMLElement.prototype;
    private readonly anchored = this.nativePopover && CSS.supports("position-try-fallbacks: --edge")
        && CSS.supports("top: anchor(--tool top)");

    private rows: { row: HTMLElement, label: HTMLElement, value: HTMLElement, minus: HTMLButtonElement, plus: HTMLButtonElement, key: string | null }[] = [];

    constructor(panel: HTMLElement, toolParameters: ToolParameters, toolsPane: ToolsPane) {
        this.panel = panel;
        this.heading.className = "active-tool-name";
        this.hint.className = "tool-hint";
        panel.append(this.heading, this.hint);
        this.toolParameters = toolParameters;
        this.toolsPane = toolsPane;

        // Native popovers escape toolbar clipping without changing tab order.
        if (!this.nativePopover) document.body.appendChild(panel);
        toolsPane.container.closest("#toolbar-layout")!.addEventListener("scroll", () => this.reposition(), true);
        window.addEventListener("resize", () => this.reposition());

        for (let i = 0; i < MAX_PARAMETER_ROWS; i++) {
            const built = this.buildRow();
            this.rows.push(built);
            this.panel.appendChild(built.row);
        }

        document.addEventListener("toolchange", this.toolChange.bind(this) as EventListener);
        onLanguageChange(() => {
            this.refreshLabels();
            this.reposition();
        });
        this.toolChange({detail: {currentTool: this.currentTool}} as CustomEvent);
    }

    // Each row is built once and reused across tools; which parameter `key`
    // it currently drives is set in `toolChange`, with +/- reading it at
    // click-time rather than being bound to a key up front.
    private buildRow(): { row: HTMLElement, label: HTMLElement, value: HTMLElement, minus: HTMLButtonElement, plus: HTMLButtonElement, key: string | null } {
        const row = document.createElement("div");
        row.className = "stepper-row";

        const info = document.createElement("div");
        info.className = "param-info";

        const label = document.createElement("span");
        label.className = "label";

        const value = document.createElement("span");
        value.className = "value";

        info.appendChild(label);
        info.appendChild(value);

        const controls = document.createElement("div");
        controls.className = "param-controls";

        const built = {row, label, value, minus: null as unknown as HTMLButtonElement, plus: null as unknown as HTMLButtonElement, key: null as string | null};

        const minus = document.createElement("button");
        minus.type = "button";
        minus.textContent = "−";
        minus.onclick = () => {
            if (built.key != null) {
                this.toolParameters.decrease(this.currentTool, built.key);
            }
        };

        const plus = document.createElement("button");
        plus.type = "button";
        plus.textContent = "+";
        plus.onclick = () => {
            if (built.key != null) {
                this.toolParameters.increase(this.currentTool, built.key);
            }
        };

        controls.appendChild(minus);
        controls.appendChild(plus);

        row.appendChild(info);
        row.appendChild(controls);
        built.minus = minus;
        built.plus = plus;
        return built;
    }

    private refreshLabels() {
        this.heading.textContent = this.toolsPane.labelFor(this.currentTool);

        const keys = parameterKeysFor(this.currentTool);
        for (let i = 0; i < this.rows.length; i++) {
            const row = this.rows[i];
            const key = keys[i] ?? null;
            row.key = key;
            row.row.hidden = key == null;
            if (key != null) {
                row.label.textContent = translate(key);
                row.label.title = translate(descriptionFor(key) ?? "");
                this.updateStepperButtons(key, row.value, row.minus, row.plus);
            }
        }

        this.hint.hidden = keys.length > 0;
        this.hint.textContent = translate(toolHints[this.currentTool]);
    }

    private toolChange(e: CustomEvent) {
        this.currentTool = e.detail.currentTool;
        this.refreshLabels();
        if (e.detail.reselected === true) {
            // Tapping the already-active tool again toggles the popover,
            // rather than re-opening a panel the user just dismissed.
            this.isOpen ? this.close() : this.open();
        } else {
            this.open();
        }
    }

    private open() {
        this.isOpen = true;
        this.panel.inert = false;
        this.panel.classList.add("open");
        if (this.nativePopover && !this.panel.matches(":popover-open")) this.panel.showPopover();
        this.reposition();
    }

    private close() {
        if (this.nativePopover && this.isOpen) this.panel.hidePopover();
        this.isOpen = false;
        this.panel.inert = true;
        this.panel.classList.remove("open");
    }

    private reposition() {
        if (!this.isOpen) {
            return;
        }
        // A position-try fallback pinned to the viewport may stay there
        // after the toolbar scrolls. Clamp against the visible button instead.
        const toolbar = this.toolsPane.toolbar;
        const anchored = this.anchored && !toolbar.scrollLeft && !toolbar.scrollTop;
        this.panel.classList.toggle("anchored", anchored);
        if (anchored) {
            this.panel.style.removeProperty("left");
            this.panel.style.removeProperty("top");
            return;
        }
        const button = this.toolsPane.toolToButtonMapping[this.currentTool];
        if (button == null) {
            return;
        }
        const buttonRect = button.getBoundingClientRect();
        const toolbarRect = toolbar.getBoundingClientRect();
        const panelRect = this.panel.getBoundingClientRect();
        const margin = 8;

        if (getComputedStyle(toolbar).flexDirection === "row") {
            // Bottom-edge toolbar: open above the whole toolbar (not just the
            // button), left-aligned to the button.
            let left = buttonRect.left;
            left = Math.max(margin, Math.min(left, window.innerWidth - panelRect.width - margin));
            this.panel.style.left = `${left}px`;
            this.panel.style.top = `${toolbarRect.top - panelRect.height - margin}px`;
        } else {
            // Right-edge toolbar: open beside the whole toolbar (not just the
            // button), top-aligned to the button.
            let top = buttonRect.top;
            const minTop = parseFloat(getComputedStyle(this.panel).getPropertyValue("--panel-top")) || margin;
            top = Math.max(margin, Math.min(Math.max(minTop, top), window.innerHeight - panelRect.height - margin));
            this.panel.style.top = `${top}px`;
            this.panel.style.left = `${toolbarRect.left - panelRect.width - margin}px`;
        }
    }

    private updateStepperButtons(key: string, valueEl: HTMLElement, minus: HTMLButtonElement, plus: HTMLButtonElement) {
        minus.title = t("Decrease {value}", translate(key));
        plus.title = t("Increase {value}", translate(key));

        const value = this.toolParameters.forTool(this.currentTool)[key];
        valueEl.textContent = String(value);
        const [min, max] = guideFor(this.currentTool, key);
        minus.setAttribute("aria-label", minus.title);
        plus.setAttribute("aria-label", plus.title);
        minus.disabled = value <= min;
        plus.disabled = value >= max;
    }
}
