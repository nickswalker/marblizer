import {t} from "./i18n.js";
import Vec2 from "./models/vector.js";
import Color from "./models/color.js";
import Operation, {ChangeBaseColorOperation} from "./operations/color_operations.js";
import InkDropOperation from "./operations/inkdrop.js";
import ScatterOperation from "./operations/scatter.js";
import LineTine from "./operations/linetine.js";
import CircularLineTine from "./operations/circularlinetine.js";
import WavyLineTine from "./operations/wavylinetine.js";
import StylusStroke from "./operations/stylus.js";
import Vortex from "./operations/vortex.js";

const STORAGE_KEY = "marblizer:draft:v1";
const VERSION = 1;

type Point = [number, number];

type SavedOperation =
    | { t: "stylus"; points: Point[]; pressures: number[]; radius: number; strength: number; sharpness: number }
    | { t: "drop"; p: Point; r: number; c: string; d: boolean }
    | { t: "scatter"; drops: Array<{p: Point; r: number; c: string}> }
    | { t: "line"; o: Point; v: Point; n: number; s: number; rc: number }
    | { t: "wavy"; o: Point; v: Point; n: number; s: number; rc: number; wave?: {amplitude: number; wavelength: number; phase: number} }
    | { t: "circle"; o: Point; r: number; n: number; s: number; cc: boolean }
    | { t: "vortex"; o: Point; r: number; cc: boolean }
    | { t: "base"; c: string };

export interface Palette {
    foreground: string;
    background: string;
    recent: string[];
}

export interface Project {
    operations: Operation[];
    size: Vec2;
    palette?: Palette;
}

interface SavedComposition {
    app?: "marblizer";
    palette?: Palette;
    version: number;
    canvas: Point;
    operations: SavedOperation[];
}

function point(vec: Vec2): Point {
    return [vec.x, vec.y];
}

function vec(point: Point): Vec2 {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
        throw new Error(t("Invalid coordinates."));
    }
    return new Vec2(point[0], point[1]);
}

function serializeOperation(operation: Operation): SavedOperation | null {
    if (operation instanceof ScatterOperation) {
        return {
            t: "scatter",
            drops: operation.drops.map(drop => ({
                p: point(drop.center),
                r: drop.radius,
                c: drop.color.toHexString(),
            })),
        };
    }

    if (operation instanceof InkDropOperation) {
        return {
            t: "drop",
            p: point(operation.position),
            r: operation.radius,
            c: operation.color.toHexString(),
            d: operation.displacing,
        };
    }

    if (operation instanceof LineTine) {
        return {
            t: "line",
            o: point(operation.origin),
            v: point(operation.line.scale(operation.dragLength)),
            n: operation.numTines,
            s: operation.spacing,
            rc: operation.reach,
        };
    }

    if (operation instanceof WavyLineTine) {
        return {
            t: "wavy",
            o: point(operation.origin),
            v: point(operation.normal.scale(operation.dragLength)),
            wave: {amplitude: operation.amplitude, wavelength: operation.wavelength, phase: operation.phase},
            n: operation.numTines,
            s: operation.spacing,
            rc: operation.reach,
        };
    }

    if (operation instanceof CircularLineTine) {
        return {
            t: "circle",
            o: point(operation.center),
            r: operation.radius,
            n: operation.numTines,
            s: operation.interval,
            cc: operation.counterClockwise,
        };
    }

    if (operation instanceof StylusStroke) {
        const {points, pressures, radius, strength, sharpness} = operation;
        return {t: "stylus", points: points.map(point), pressures, radius, strength, sharpness};
    }
    if (operation instanceof Vortex) {
        return {
            t: "vortex",
            o: point(operation.center),
            r: operation.radius,
            cc: operation.counterclockwise,
        };
    }

    if (operation instanceof ChangeBaseColorOperation) {
        return {t: "base", c: operation.newBaseColor.toHexString()};
    }

    return null;
}

function reviveOperation(operation: SavedOperation): Operation | null {
    switch (operation.t) {
        case "scatter": {
            const drops: Array<{center: Vec2; radius: number; color: Color}> = [];
            for (const d of operation.drops) {
                const color = Color.withHex(d.c);
                if (color == null) return null;
                drops.push({center: vec(d.p), radius: d.r, color});
            }
            return new ScatterOperation(drops);
        }
        case "drop": {
            const color = Color.withHex(operation.c);
            return color == null ? null : new InkDropOperation(vec(operation.p), operation.r, color, operation.d);
        }
        case "line":
            return new LineTine(vec(operation.o), vec(operation.v), operation.n, operation.s, operation.rc);
        case "wavy":
            return new WavyLineTine(vec(operation.o), vec(operation.v), operation.n, operation.s, operation.rc, operation.wave);
        case "circle":
            return new CircularLineTine(vec(operation.o), operation.r, operation.n, operation.s, operation.cc);
        case "stylus":
            return new StylusStroke(operation.points.map(vec), operation.radius, operation.strength,
                operation.sharpness, operation.pressures);
        case "vortex":
            return new Vortex(vec(operation.o), operation.r, operation.cc);
        case "base": {
            const color = Color.withHex(operation.c);
            return color == null ? null : new ChangeBaseColorOperation(color);
        }
    }
}

export function serializeProject(project: Project): string {
    const operations = project.operations.map(serializeOperation);
    if (operations.some(op => op == null)) throw new Error(t("Unsupported operation."));
    const data: SavedComposition = {
        app: "marblizer", version: VERSION, canvas: point(project.size),
        palette: project.palette, operations: operations as SavedOperation[],
    };
    return JSON.stringify(data);
}

function validateColor(hex: string) {
    if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(t("Invalid project color."));
}

// The same format serves local drafts and downloaded projects. Validate
// external data before allocating any geometry or replacing the live drawing.
export function parseProject(raw: string, draft = false): Project {
    const data: SavedComposition = JSON.parse(raw);
    if (!data || (data.app !== "marblizer" && !(draft && data.app === undefined)) ||
        data.version !== VERSION || !Array.isArray(data.operations)) {
        throw new Error(t("Expected a Marblizer project (version 1)."));
    }
    const size = vec(data.canvas);
    if (!data.canvas.every(n => Number.isSafeInteger(n) && n > 0)) throw new Error(t("Invalid canvas size."));
    const {palette} = data;
    if (palette !== undefined) {
        if (!palette || !Array.isArray(palette.recent) || palette.recent.length !== 5) {
            throw new Error(t("Invalid project palette."));
        }
        [palette.foreground, palette.background, ...palette.recent].forEach(validateColor);
    }

    let perimeter = 0;
    let count = 0;
    const invalid = () => { throw new Error(t("Invalid drawing operation.")); };
    function deposit(drop: {p: Point; r: number; c: string}) {
        validateColor(drop.c);
        if (!Number.isFinite(drop.r) || drop.r <= 0) invalid();
        perimeter += drop.r;
        count++;
    }
    const operations = data.operations.map(item => {
        if (!item || typeof item !== "object") invalid();
        if ((item.t === "line" || item.t === "wavy" || item.t === "circle") && (!Number.isSafeInteger(item.n) || item.n < 0 || !Number.isFinite(item.s) || item.s <= 0)) invalid();
        switch (item.t) {
            case "scatter":
                if (!Array.isArray(item.drops)) invalid();
                item.drops.forEach(deposit);
                break;
            case "stylus":
                if (!Array.isArray(item.points) || !Array.isArray(item.pressures) ||
                    ![item.radius, item.strength, item.sharpness].every(Number.isFinite)) invalid();
                break;
            case "drop":
                if (typeof item.d !== "boolean") invalid();
                deposit(item);
                break;
            case "base":
                validateColor(item.c);
                break;
            case "line":
            case "wavy":
                if (!(item.s > 0) || !Number.isFinite(vec(item.v).length()) || !vec(item.v).length() ||
                    (item.rc !== undefined && !(Number.isFinite(item.rc) && item.rc > 0))) invalid();
                if (item.t === "wavy" && item.wave !== undefined) {
                    const {wavelength, amplitude, phase} = item.wave;
                    if (![wavelength, amplitude, phase].every(Number.isFinite) || wavelength <= 0) invalid();
                }
                break;
            case "circle":
            case "vortex":
                if (typeof item.cc !== "boolean" || !Number.isFinite(item.r) || item.r < 0 ||
                    (item.t === "vortex" && !item.r)) invalid();
                break;
            default: invalid();
        }
        const op = reviveOperation(item);
        if (!op) throw new Error(t("Unknown operation."));
        if (op instanceof StylusStroke) count += op.pulls.length;
        // The vector renderer samples roughly 126 vertices per pixel of radius.
        if (!draft && (perimeter > 50000 || count > 50000 || data.operations.length > 50000)) {
            throw new Error(t("This project is too large for safe vector replay."));
        }
        return op;
    });
    return {size, operations, palette};
}

export function saveCompositionDraft(project: Project) {
    try {
        localStorage.setItem(STORAGE_KEY, serializeProject(project));
    } catch (e) {
        console.warn("Unable to save marbling draft.", e);
    }
}

export function loadCompositionDraft(): Project | null {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw == null ? null : parseProject(raw, true);
    } catch (e) {
        console.warn("Unable to load marbling draft.", e);
        return null;
    }
}

export function clearCompositionDraft() {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
        console.warn("Unable to clear marbling draft.", e);
    }
}
