import {resolveBaseColor} from "./renderer/gpu/op_buffer.js";
import Vec2 from "./models/vector.js";
import Color from "./models/color.js";
import Operation from "./operations/color_operations.js";
import MarblingRenderer from "./renderer/curve_renderer.js";
import {clearCompositionDraft, saveCompositionDraft, Palette, Project} from "./composition_storage.js";

export default class CompositionController implements MarblingRenderer {
    private renderer: MarblingRenderer;
    private history: Operation[] = [];
    private redoHistory: Operation[] = [];
    private stateChanged: (added?: Operation[]) => void = () => {};

    private projectSize?: Vec2;

    constructor(renderer: MarblingRenderer, private colors: {palette: Palette; backgroundColor: Color; onPaletteChange: () => void}) {
        this.renderer = renderer;
        colors.onPaletteChange = () => this.persist();
    }

    setRenderer(renderer: MarblingRenderer) {
        this.renderer = renderer;
        this.replay();
        this.notifyStateChanged();
    }

    onStateChanged(callback: (added?: Operation[]) => void) {
        this.stateChanged = callback;
    }

    applyOperations(operations: Operation[]) {
        if (operations.length === 0) {
            return;
        }
        this.history.push(...operations);
        this.redoHistory = [];
        this.renderer.applyOperations(operations);
        this.colors.backgroundColor = resolveBaseColor(operations, this.colors.backgroundColor);
        this.persist();
        this.notifyStateChanged(operations);
    }

    reset() {
        this.projectSize = undefined;
        this.history = [];
        this.redoHistory = [];
        this.colors.backgroundColor = resolveBaseColor(this.history, new Color(220, 210, 210));
        this.renderer.reset();
        clearCompositionDraft();
        this.notifyStateChanged();
    }

    setSize(width: number, height: number) {
        this.renderer.setSize(width, height);
    }

    getHistory(): Operation[] {
        return this.history;
    }

    getColorsAt(points: Vec2[]): Promise<(Color | null)[]> {
        return this.renderer.getColorsAt(points);
    }

    save() {
        this.renderer.save();
    }

    project(): Project {
        return {
            size: this.projectSize ?? new Vec2(window.innerWidth, window.innerHeight),
            operations: this.history.slice(),
            palette: this.colors.palette,
        };
    }

    undo() {
        const operation = this.history.pop();
        if (operation == null) {
            return;
        }
        this.redoHistory.push(operation);
        this.replay();
        this.persist();
        this.notifyStateChanged();
    }

    redo() {
        const operation = this.redoHistory.pop();
        if (operation == null) {
            return;
        }
        this.history.push(operation);
        this.replay();
        this.persist();
        this.notifyStateChanged();
    }

    canUndo(): boolean {
        return this.history.length > 0;
    }

    canRedo(): boolean {
        return this.redoHistory.length > 0;
    }

    restore(project: Project) {
        this.projectSize = project.size;
        if (project.palette) this.colors.palette = project.palette;
        this.history = project.operations.slice();
        this.redoHistory = [];
        this.replay();
        this.persist();
        this.notifyStateChanged();
    }

    private replay() {
        this.colors.backgroundColor = resolveBaseColor(this.history, new Color(220, 210, 210));
        this.renderer.reset();
        this.renderer.applyOperations(this.history);
    }

    private persist() {
        if (this.history.length === 0) {
            clearCompositionDraft();
            return;
        }
        saveCompositionDraft(this.project());
    }

    private notifyStateChanged(added?: Operation[]) {
        this.stateChanged(added);
    }
}
