import {t, translate} from "../i18n.js";
import {default as ControlsPane, UICommand} from "./panes/controlspane.js";
import type {Project} from "../composition_storage.js";
import type FileDialog from "./components/file-dialog.js";
import Operation, {InkDeposit} from "../operations/color_operations.js";
import ToolsPane from "./panes/toolspane.js";
import ColorPane from "./panes/colorpane.js";
import type ScriptingPane from "./panes/scriptingpane.js";
import Vec2 from "../models/vector.js";
import MarblingKeyboardUI, {KeyboardShortcut} from "./keyboard.js";
import CursorOverlay from "./cursor/cursor_overlay.js";
import VectorFieldOverlay from "./vector_field_overlay.js";
import FpsOverlay from "./fps_overlay.js";
import InkPreviewOverlay from "./ink_preview_overlay.js";
import InkDropOperation from "../operations/inkdrop.js";
import ScatterOperation from "../operations/scatter.js";
import {parameterKeysFor, Tool} from "./tools.js";
import StylusStroke from "../operations/stylus.js";
import Vortex from "../operations/vortex.js";
import {counterclockwiseForDrag} from "../operations/rotation_direction.js";
import CircularLineTine from "../operations/circularlinetine.js";
import WavyLineTine from "../operations/wavylinetine.js";
import LineTine from "../operations/linetine.js";
import HelpDialog from "./components/help-dialog.js";
import UserProgram from "../scripting/user_program.js";
import MarblingRenderer from "../renderer/curve_renderer.js";
import ParameterStepperPane from "./panes/parameter_stepper_pane.js";


function trackEvent(path: string) {
    const gc = (window as any).goatcounter;
    if (gc?.count) {
        gc.count({ path: `marblizer.${path}`, event: true });
    }
}

// The UI talks to whichever rendering backend (vector or, later, GPU) is
// active purely through the shared renderer interface.
export interface MarblingRendererDelegate extends MarblingRenderer {
    undo(): void;

    redo(): void;

    project(): Project;
    restore(project: Project): void;

    canUndo(): boolean;

    canRedo(): boolean;
}

export interface MarblingUIDelegate {
    applyCommand(command: UICommand): void
}

export default class MarblingUI implements MarblingUIDelegate {
    toolsPane: ToolsPane;
    colorPane: ColorPane;
    controlsPane: ControlsPane;
    private fileDialog?: FileDialog;
    private scriptingPane?: ScriptingPane;
    private loadingEditor = false;
    private lastMouseCoord: Vec2 | null = null;
    private mouseDownCoord: Vec2 | null = null;
    private mouseInterval: number = 0;
    private helpDialog: HelpDialog;
    private keyboardManager: MarblingKeyboardUI;
    private cursorOverlay: CursorOverlay;
    private vectorFieldOverlay: VectorFieldOverlay;
    private fpsOverlay: FpsOverlay;
    readonly inkPreviewOverlay: InkPreviewOverlay;
    private readonly toolbarPanels: HTMLElement[];
    private cancelTarget: HTMLElement | null = null;
    // Tracks which pointer is drawing (captured on mouseDown) so a second,
    // simultaneous touch can be told apart from it and used for the
    // swipe-to-adjust-parameter gesture below.
    private primaryPointerId: number | null = null;
    private secondaryPointerId: number | null = null;
    private secondarySwipeStartY: number = 0;
    private secondarySwipeSteps: number = 0;
    // Vertical pixels of second-finger movement per parameter step; mirrors
    // the wheel-delta threshold built into adjustToolParameter's callers.
    private static readonly SWIPE_STEP_PX = 24;
    private scatterPendingDrops: InkDeposit[] = [];

    constructor(container: HTMLElement, toolsContainer: HTMLElement, optionsContainer: HTMLElement, colorContainer: HTMLElement, private readonly textContainer: HTMLElement, parametersContainer: HTMLElement) {
        this.toolbarPanels = [optionsContainer, ...optionsContainer.querySelectorAll<HTMLElement>(".marbling-pane")];
        this.toolsPane = new ToolsPane(toolsContainer);
        this.colorPane = new ColorPane(colorContainer);
        this.toolsPane.annotateTooltip(this.colorPane.foregroundPicker, "Choose the color for your next drops of ink.");
        this.toolsPane.annotateTooltip(this.colorPane.backgroundPicker, "Change the paper beneath your ink. You can undo this change.");
        this.controlsPane = new ControlsPane(optionsContainer);
        this.controlsPane.uiDelegate = this;
        new ParameterStepperPane(parametersContainer, this.toolsPane.toolParameters, this.toolsPane);
        this.helpDialog = new HelpDialog();
        document.body.appendChild(this.helpDialog);
        this.keyboardManager = new MarblingKeyboardUI();
        this.keyboardManager.keyboardDelegate = this;
        container.addEventListener("pointerdown", this.mouseDown.bind(this));
        container.addEventListener("pointerup", this.mouseUp.bind(this));
        container.addEventListener("pointercancel", this.mouseUp.bind(this));
        container.addEventListener("pointermove", this.mouseMove.bind(this));
        container.addEventListener("wheel", this.scroll.bind(this), {passive: false});
        document.addEventListener("pointerout", this.mouseOut.bind(this));
        this.inkPreviewOverlay = new InkPreviewOverlay(container, () => this.colorPane.currentColor);
        this.cursorOverlay = new CursorOverlay(container);
        this.vectorFieldOverlay = new VectorFieldOverlay(container);
        this.fpsOverlay = new FpsOverlay(container);
        document.addEventListener("toolchange", () => {
            if (this.path.length) {
                if (this.toolsPane.currentTool !== Tool.Stylus) this.mouseOut();
                else this.previewStroke();
            }
        });
    }

    _delegate!: MarblingRendererDelegate;

    set delegate(delegate: MarblingRendererDelegate) {
        this._delegate = delegate;
        this.toolsPane.delegate = delegate;
        this.controlsPane.delegate = delegate;
        this.colorPane.delegate = delegate;
        this.syncHistoryControls();
    }

    private _size!: Vec2;

    set size(size: Vec2) {
        this.inkPreviewOverlay.setSize(size.x, size.y);
        this.cursorOverlay.setSize(size.x, size.y);
        this.vectorFieldOverlay.setSize(size.x, size.y);
        this._size = size;
    }

    didPressShortcut(shortcut: KeyboardShortcut): void {
        switch (shortcut) {
            case KeyboardShortcut.S:
                if (this.keyboardManager.controlDown || this.keyboardManager.metaDown) {
                    this._delegate.save();
                } else {
                    void this.openEditor();
                }
                return;
            case KeyboardShortcut.Undo:
                this._delegate.undo();
                this.syncHistoryControls();
                return;
            case KeyboardShortcut.Redo:
                this._delegate.redo();
                this.syncHistoryControls();
                return;
            case KeyboardShortcut.ToggleFullscreen:
                this.toggleFullscreen();
                return;
            case KeyboardShortcut.Up:
                this.adjustToolParameter(0, 1);
                return;
            case KeyboardShortcut.Down:
                this.adjustToolParameter(0, -1);
                return;
            case KeyboardShortcut.Right:
                this.adjustToolParameter(1, 1);
                return;
            case KeyboardShortcut.Left:
                this.adjustToolParameter(1, -1);
                return;
            case KeyboardShortcut.R:
                if (confirm(t("Clear the composition?"))) {
                    this._delegate.reset();
                    this.syncHistoryControls();
                }
                return;
            case KeyboardShortcut.F:
                this.applyCommand(UICommand.ShowField);
                return;
            case KeyboardShortcut.G:
                this.fpsOverlay.toggleVisibility();
                return;
            case KeyboardShortcut.BracketLeft:
                this.vectorFieldOverlay.decreaseResolution();
                return;
            case KeyboardShortcut.BracketRight:
                this.vectorFieldOverlay.increaseResolution();
                return;
            case KeyboardShortcut.D:
                this.toolsPane.selectTool(Tool.Drop);
                return;
            case KeyboardShortcut.X:
                this.toolsPane.selectTool(Tool.Spatter);
                return;
            case KeyboardShortcut.L:
                this.toolsPane.selectTool(Tool.TineLine);
                return;
            case KeyboardShortcut.C:
                this.toolsPane.selectTool(Tool.CircularTine);
                return;
            case KeyboardShortcut.W:
                this.toolsPane.selectTool(Tool.WavyLine);
                return;
            case KeyboardShortcut.P:
                this.toolsPane.selectTool(Tool.Stylus);
                return;
            case KeyboardShortcut.V:
                this.toolsPane.selectTool(Tool.Vortex);
                return;
            case KeyboardShortcut.QuestionMark:
                if (this.keyboardManager.shiftDown) {
                    this.helpDialog.show();
                }
                return;

        }
    }

    applyCommand(command: UICommand): void {
        switch (command) {
            case UICommand.Reset: {
                if (confirm(t("Clear the composition?"))) {
                    this._delegate.reset();
                    this.syncHistoryControls();
                }
                return;
            }
            case UICommand.Save: {
                this._delegate.save();
                trackEvent("download-png");
                return;
            }
            case UICommand.Files: {
                void this.openFiles();
                return;
            }
            case UICommand.Undo: {
                this._delegate.undo();
                this.syncHistoryControls();
                return;
            }
            case UICommand.Redo: {
                this._delegate.redo();
                this.syncHistoryControls();
                return;
            }
            case UICommand.ShowField: {
                this.controlsPane.toggleField();
                this.vectorFieldOverlay.toggleVisibility();
                return;
            }
            case UICommand.ShowHelp: {
                this.helpDialog.show();
                trackEvent("help-open");
                return;
            }
            case UICommand.ToggleFullscreen: {
                this.toggleFullscreen();
                return;
            }
            case UICommand.ShowScriptEditor: {
                void this.openEditor();
            }
        }
    }

    private async openFiles() {
        try {
            const {default: FileDialog} = await import("./components/file-dialog.js");
            if (!this.fileDialog) {
                this.fileDialog = new FileDialog();
                document.body.appendChild(this.fileDialog);
            }
            this.fileDialog.present(this._delegate);
        } catch (error) {
            alert(error);
        }
    }

    private async openEditor() {
        if (this.loadingEditor || this.scriptingPane?.active) {
            return;
        }
        this.keyboardManager.acceptingNewKeys = false;
        this.loadingEditor = true;
        try {
            if (!this.scriptingPane) {
                const {default: ScriptingPane} = await import("./panes/scriptingpane.js");
                this.scriptingPane = new ScriptingPane(this.textContainer);
            }
            this.scriptingPane.getInput(this.didEnterInput.bind(this));
        } catch (error) {
            this.keyboardManager.acceptingNewKeys = true;
            console.error(error);
            alert(t("Could not load the script editor. Check your connection and reload the page."));
        } finally {
            this.loadingEditor = false;
        }
    }

    private async didEnterInput(input: string | null) {
        this.keyboardManager.acceptingNewKeys = true;
        if (input == null) {
            return;
        }
        let result: Operation[] | null = null;
        try {
            const userProgram = new UserProgram(input);
            result = await userProgram.execute(this._size, {
                history: this._delegate.getHistory(),
                foregroundColor: this.colorPane.currentColor,
                backgroundColor: this.colorPane.backgroundColor,
                getColorsAt: (points) => this._delegate.getColorsAt(points),
            });
        } catch (e) {
            alert(e);
        }
        if (result != null && result.length > 0) {
            this._delegate.applyOperations(result);
            this.syncHistoryControls();
            trackEvent("run-script");
        }

    }

    private path: Vec2[] = [];
    private weights: number[] = [];
    private strokeFrame = 0;

    private sample(e: PointerEvent) {
        const point = new Vec2(e.offsetX, e.offsetY);
        const previous = this.path[this.path.length-1];
        // Pen lift reports zero, so keep the last contact pressure at the endpoint.
        const lastPressure = this.weights[this.weights.length-1] ?? 1;
        const pressure = e.pointerType === "pen" ? (e.pressure || lastPressure) : 1;
        if (previous && point.sub(previous).length() < (e.type === "pointerup" ? 0.01 : 2)) return;
        // Merge nearly straight samples only while pressure stays steady.
        const before = this.path[this.path.length-2];
        if (before && Math.abs(pressure-lastPressure) < 0.03 &&
            Math.abs(pressure-this.weights[this.weights.length-2]) < 0.03) {
            const a = previous.sub(before), b = point.sub(previous);
            if (a.dot(b) > 0 && Math.abs(a.x*b.y-a.y*b.x) < 0.4*point.sub(before).length()) {
                this.path.pop();
                this.weights.pop();
            }
        }
        this.path.push(point);
        this.weights.push(pressure);
    }

    private stroke() {
        if (this.path.length < 2) return null;
        const {radius, strength, sharpness} = this.toolsPane.toolParameters.forTool(Tool.Stylus);
        // Smooth pointer jitter without moving either endpoint.
        const points = this.path.map((p, i, path) => {
            if (i === 0 || i === path.length-1) return p;
            const offset = path[i-1].add(path[i+1]).scale(0.5).sub(p);
            return p.add(offset.scale(Math.min(0.5, 3 / (offset.length() || 1))));
        });
        try {
            return new StylusStroke(points, radius, strength, sharpness, this.weights);
        } catch (error) {
            if (!(error instanceof RangeError)) throw error;
            this.mouseOut();
            alert(translate(error.message));
            return null;
        }
    }

    private previewStroke() {
        if (this.strokeFrame) return;
        this.strokeFrame = requestAnimationFrame(() => {
            this.strokeFrame = 0;
            const stroke = this.stroke();
            this.inkPreviewOverlay.setStylusPreview(stroke);
            this.vectorFieldOverlay.previewOperation = stroke;
        });
    }

    private clearStroke() {
        if (!this.path.length) return;
        cancelAnimationFrame(this.strokeFrame);
        this.strokeFrame = 0;
        this.path = [];
        this.weights = [];
        this.inkPreviewOverlay.setStylusPreview(null);
        this.vectorFieldOverlay.previewOperation = null;
    }

    private mouseDown(e: PointerEvent) {
        if (this.mouseDownCoord == null) {
            (e.target as Element).setPointerCapture?.(e.pointerId);
            this.primaryPointerId = e.pointerId;
            const x = e.offsetX;
            const y = e.offsetY;
            this.mouseDownCoord = new Vec2(x, y);
            this.setCancelTarget(null);
            if (this.toolsPane.currentTool === Tool.Stylus) {
                this.sample(e);
                return;
            }
            if (this.toolsPane.currentTool === Tool.Spatter) {
                this.mouseHeldHandler(true);
            }
            this.mouseInterval = setInterval(this.mouseHeldHandler.bind(this), 50)
        } else if (this.secondaryPointerId == null && e.pointerId !== this.primaryPointerId) {
            // A second finger touching down while the first is drawing
            // starts the swipe gesture instead of a second drawing pointer.
            this.secondaryPointerId = e.pointerId;
            this.secondarySwipeStartY = e.clientY;
            this.secondarySwipeSteps = 0;
        }
    }

    // Pointer capture suppresses boundary events. Only the visible panels
    // have boxes: two on desktop, one shared strip on narrow screens.
    private toolbarAt(x: number, y: number) {
        return this.toolbarPanels.find(panel => {
            const rect = panel.getBoundingClientRect();
            return rect.width && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
        }) ?? null;
    }

    private setCancelTarget(panel: HTMLElement | null) {
        if (this.cancelTarget === panel) return;
        this.cancelTarget?.classList.remove("drag-cancel-target");
        this.cancelTarget = panel;
        panel?.classList.add("drag-cancel-target");
    }

    private mouseUp(e: PointerEvent) {
        if (e.pointerId === this.secondaryPointerId) {
            this.secondaryPointerId = null;
            return;
        }
        if (this.mouseDownCoord == null || e.pointerId !== this.primaryPointerId) {
            return;
        }
        const wasCancelled = e.type === "pointercancel" || this.toolbarAt(e.clientX, e.clientY) !== null;
        this.setCancelTarget(null);
        if (wasCancelled) {
            this.clearStroke();
            this.scatterPendingDrops = [];
            this.inkPreviewOverlay.setScatterPreview(null);
            this.lastMouseCoord = null;
            this.mouseDownCoord = null;
            clearInterval(this.mouseInterval);
            this.mouseInterval = 0;
            return;
        }
        const x = e.offsetX;
        const y = e.offsetY;
        let operation: Operation;
        const currentCoord = new Vec2(x, y);
        switch (this.toolsPane.currentTool) {
            case Tool.Stylus: {
                this.sample(e);
                const stroke = this.stroke();
                this.clearStroke();
                if (stroke?.pulls.length) {
                    this._delegate.applyOperations([stroke]);
                    this.syncHistoryControls();
                }
                break;
            }
            case Tool.Spatter:
                if (this.scatterPendingDrops.length > 0) {
                    this._delegate.applyOperations([new ScatterOperation(this.scatterPendingDrops)]);
                    this.syncHistoryControls();
                }
                this.scatterPendingDrops = [];
                this.inkPreviewOverlay.setScatterPreview(null);
                break;
            case Tool.Drop:
                const dropRadius = this.toolsPane.toolParameters.forTool(Tool.Drop)['radius'];
                operation = new InkDropOperation(new Vec2(x, y), dropRadius, this.colorPane.currentColor, !this.keyboardManager.shiftDown);
                this._delegate.applyOperations([operation]);
                this.syncHistoryControls();
                break;
            case Tool.TineLine: {
                const direction = currentCoord.sub(this.mouseDownCoord);
                if (direction.length() > 0.03) {
                    const numTines = this.toolsPane.toolParameters.forTool(Tool.TineLine)['numTines'];
                    const spacing = this.toolsPane.toolParameters.forTool(Tool.TineLine)['spacing'];
                    const reach = this.toolsPane.toolParameters.forTool(Tool.TineLine)['reach'];
                    operation = new LineTine(this.mouseDownCoord, direction, numTines, spacing, reach);
                    this._delegate.applyOperations([operation]);
                    this.syncHistoryControls();
                }
                break;
            }
            case Tool.WavyLine: {
                const direction = currentCoord.sub(this.mouseDownCoord);
                if (direction.length() > 0.03) {
                    const numTines = this.toolsPane.toolParameters.forTool(Tool.WavyLine)['numTines'];
                    const spacing = this.toolsPane.toolParameters.forTool(Tool.WavyLine)['spacing'];
                    const reach = this.toolsPane.toolParameters.forTool(Tool.WavyLine)['reach'];
                    operation = new WavyLineTine(this.mouseDownCoord, direction, numTines, spacing, reach);
                    this._delegate.applyOperations([operation]);
                    this.syncHistoryControls();
                }
                break;
            }
            case Tool.CircularTine: {
                const direction = currentCoord.sub(this.mouseDownCoord);
                const radius = direction.length();
                const numTines = this.toolsPane.toolParameters.forTool(Tool.CircularTine)['numTines'];
                const spacing = this.toolsPane.toolParameters.forTool(Tool.CircularTine)['spacing'];
                if (radius > 0.03) {
                    operation = new CircularLineTine(this.mouseDownCoord, radius, numTines, spacing, counterclockwiseForDrag(direction));
                    this._delegate.applyOperations([operation]);
                    this.syncHistoryControls();
                }
                break;
            }
            case Tool.Vortex: {
                const direction = currentCoord.sub(this.mouseDownCoord);
                const radius = direction.length();
                if (radius > 0.03) {
                    operation = new Vortex(this.mouseDownCoord, radius, counterclockwiseForDrag(direction));
                    this._delegate.applyOperations([operation]);
                    this.syncHistoryControls();
                }
                break;
            }

        }
        this.lastMouseCoord = null;
        this.mouseDownCoord = null;
        this.primaryPointerId = null;
        clearInterval(this.mouseInterval);
        this.mouseInterval = 0;
    }

    private mouseMove(e: PointerEvent) {
        if (e.pointerId === this.secondaryPointerId) {
            this.handleSecondarySwipe(e);
            return;
        }
        const x = e.offsetX;
        const y = e.offsetY;
        this.lastMouseCoord = new Vec2(x, y);
        if (this.mouseDownCoord != null) {
            if (e.pointerId !== this.primaryPointerId) return;
            this.setCancelTarget(this.toolbarAt(e.clientX, e.clientY));
            if (this.path.length && !this.cancelTarget) {
                if (e.pointerType === "pen") {
                    for (const sample of e.getCoalescedEvents?.() ?? []) this.sample(sample);
                }
                this.sample(e);
                this.previewStroke();
            }
        }
    }

    private mouseOut(e?: PointerEvent) {
        if (this.path.length && e && e.pointerId !== this.primaryPointerId) return;
        this.clearStroke();
        this.scatterPendingDrops = [];
        this.inkPreviewOverlay.setScatterPreview(null);
        this.mouseDownCoord = null;
        this.lastMouseCoord = null;
        this.primaryPointerId = null;
        this.secondaryPointerId = null;
        this.setCancelTarget(null);
    }

    // A second finger touching down while the first draws adjusts the
    // active tool's primary parameter as it moves vertically, the touch
    // equivalent of the scroll wheel (down = increase, up = decrease,
    // see `scroll` below).
    private handleSecondarySwipe(e: PointerEvent) {
        const totalDelta = e.clientY - this.secondarySwipeStartY;
        const steps = Math.trunc(totalDelta / MarblingUI.SWIPE_STEP_PX);
        const diff = steps - this.secondarySwipeSteps;
        for (let i = 0; i < Math.abs(diff); i++) {
            this.adjustToolParameter(0, diff > 0 ? 1 : -1);
        }
        this.secondarySwipeSteps = steps;
    }

    // force bypasses the per-tick coin flip, used to deposit a guaranteed
    // first dot on mouseDown instead of waiting on the 50ms interval.
    private mouseHeldHandler(force: boolean = false) {
        switch (this.toolsPane.currentTool) {
            case Tool.Spatter:
                if (this.mouseDownCoord != null && !this.cancelTarget) {
                    const dropRadius = this.toolsPane.toolParameters.forTool(Tool.Spatter)['dropRadius'];
                    const scatterRadius = this.toolsPane.toolParameters.forTool(Tool.Spatter)['scatterRadius'];
                    const currentColor = this.colorPane.currentColor;
                    if (force || Math.random() < 0.5) {
                        const origin = this.lastMouseCoord ?? this.mouseDownCoord;
                        const angle = Math.random() * 2 * Math.PI;
                        const r = Math.sqrt(Math.random()) * scatterRadius;
                        const center = origin.add(new Vec2(Math.cos(angle) * r, Math.sin(angle) * r));
                        const radius = Math.random() * 6 + dropRadius - 3;
                        this.scatterPendingDrops.push({center, radius, color: currentColor});
                        this.inkPreviewOverlay.setScatterPreview(new ScatterOperation(this.scatterPendingDrops));
                    }
                }
        }
    }


    private scroll(e: WheelEvent) {
        e.preventDefault();
        const delta = e.deltaY;
        const index = this.keyboardManager.shiftDown ? 1 : 0;
        this.adjustToolParameter(index, delta > 0 ? 1 : -1);
    }

    // Arrow keys and the scroll wheel only reach the first two parameters of
    // the active tool (index 0/1, i.e. what used to be called "primary" and
    // "secondary"); any further parameters are reachable only via the
    // on-screen stepper popover.
    private adjustToolParameter(index: number, direction: 1 | -1) {
        const tool = this.toolsPane.currentTool;
        const key = parameterKeysFor(tool)[index];
        if (key == null) {
            return;
        }
        if (direction > 0) {
            this.toolsPane.toolParameters.increase(tool, key);
        } else {
            this.toolsPane.toolParameters.decrease(tool, key);
        }
    }

    syncHistoryControls() {
        if (this._delegate == null) {
            return;
        }
        this.controlsPane.setHistoryState(this._delegate.canUndo(), this._delegate.canRedo());
    }

    private toggleFullscreen() {
        try {
            if (document.fullscreenElement == null) {
                document.documentElement.requestFullscreen();
            } else {
                document.exitFullscreen();
            }
        } catch (e) {
            alert(e);
        }
    }


}
