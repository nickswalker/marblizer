import {t, translate} from "../i18n.js";
import Vec2 from "../models/vector.js";
import Color, {colorSets} from "../models/color.js";
import CircularLineTine from "../operations/circularlinetine.js";
import InkDropOperation from "../operations/inkdrop.js";
import ScatterOperation from "../operations/scatter.js";
import LineTine from "../operations/linetine.js";
import StylusStroke from "../operations/stylus.js";
import Vortex from "../operations/vortex.js";
import WavyLineTine from "../operations/wavylinetine.js";
import Operation, {ChangeBaseColorOperation} from "../operations/color_operations.js";

// Compile a function body that can await canvas samples.
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;

// Context supplied per run, since it depends on the live drawing state.
export interface UserProgramContext {
    history: Operation[];
    foregroundColor: Color;
    backgroundColor: Color;
    getColorsAt: (points: Vec2[]) => Promise<(Color | null)[]>;
}

export default class UserProgram {
    private executable: Function;

    constructor(source: string) {
        this.executable = new AsyncFunction(source);
        (globalThis as any).Vec2 = Vec2;
        (globalThis as any).Color = Color;
        (globalThis as any).CircularLineTine = CircularLineTine;
        (globalThis as any).InkDropOperation = InkDropOperation;
        (globalThis as any).ScatterOperation = ScatterOperation;
        (globalThis as any).LineTine = LineTine;
        (globalThis as any).StylusStroke = StylusStroke;
        (globalThis as any).Vortex = Vortex;
        (globalThis as any).WavyLineTine = WavyLineTine;
        (globalThis as any).ChangeBaseColorOperation = ChangeBaseColorOperation;
        (globalThis as any).colorSets = colorSets;
    }

    static fromBase64(binary: string): UserProgram {
        return new UserProgram(atob(binary));
    }

    asBase64String(): string {
        return btoa(this.executable.toString());
    }

    async execute(canvasSize: Vec2, context: UserProgramContext): Promise<Operation[]> {
        const scriptData = {
            canvasWidth: canvasSize.x,
            canvasHeight: canvasSize.y,
            history: context.history.slice(),
            foregroundColor: context.foregroundColor,
            backgroundColor: context.backgroundColor,
            colorAt: async (point: Vec2): Promise<Color | null> => (await context.getColorsAt([point]))[0],
            colorsAt: (points: Vec2[]): Promise<(Color | null)[]> => context.getColorsAt(points),
        };
        let result: unknown;
        try {
            result = await this.executable.call(scriptData);
        } catch (error) {
            if (error instanceof Error) error.message = translate(error.message);
            throw error;
        }
        if (!Array.isArray(result)) {
            throw new TypeError(t("Return an array of operations, or return [] to leave the canvas unchanged."));
        }
        // Check the entire batch before the controller appends anything to history.
        for (const [index, op] of result.entries()) {
            if (!validOperation(op)) {
                throw new TypeError(t("Invalid operation at index {value}. Check its constructor, coordinates, colors and dimensions.", String(index)));
            }
        }
        return result;
    }

}

function validPoint(point: Vec2) {
    return point instanceof Vec2 && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function validColor(color: Color) {
    return color instanceof Color && [color.r, color.g, color.b].every(c => Number.isFinite(c) && c >= 0 && c <= 255);
}

function positive(value: number) {
    return Number.isFinite(value) && value > 0;
}

function validOperation(op: unknown): boolean {
    if (op instanceof ChangeBaseColorOperation) return validColor(op.newBaseColor);
    if (op instanceof InkDropOperation) {
        return validPoint(op.position) && positive(op.radius) && validColor(op.color);
    }
    if (op instanceof ScatterOperation) {
        if (!Array.isArray(op.drops)) return false;
        for (const drop of op.drops) {
            if (!drop || !validPoint(drop.center) || !positive(drop.radius) || !validColor(drop.color)) return false;
        }
        return true;
    }
    if (op instanceof StylusStroke) return op.pulls.length > 0;
    if (op instanceof Vortex) return validPoint(op.center) && positive(op.radius);
    if (op instanceof CircularLineTine) {
        // Older scripts use zero interval for a single ring.
        return validPoint(op.center) && Number.isFinite(op.radius) && op.radius >= 0 &&
            Number.isInteger(op.numTines) && op.numTines >= 0 && Number.isFinite(op.interval) && op.interval >= 0;
    }
    if (op instanceof WavyLineTine &&
        (!positive(op.wavelength) || !Number.isFinite(op.amplitude) || !Number.isFinite(op.phase))) return false;
    if (op instanceof LineTine || op instanceof WavyLineTine) {
        return validPoint(op.origin) && positive(op.dragLength) && positive(op.reach) &&
            Number.isInteger(op.numTines) && op.numTines >= 0 && positive(op.spacing);
    }
    return false;
}
