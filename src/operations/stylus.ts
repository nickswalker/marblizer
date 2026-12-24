import Vec2 from "../models/vector.js";
import type Operation from "./color_operations.js";
import type {Displacement} from "./color_operations.js";

// One short pull, centered halfway along a segment. Coordinates relative to
// the center and the pull vector are normalized by the radius.
export interface Pull {
    x: number; y: number; dx: number; dy: number; radius: number; focus: number;
}

// On each chord parallel to the drag, this fractional linear map fixes both
// endpoints. Perpendicular distance is unchanged, so negating the pull gives
// the exact inverse. Keep in sync with colorAt in marbling_shader.ts.
export function pullFactor(x: number, y: number, dx: number, dy: number, focus: number, sign: number) {
    const remaining = 1 - x*x - y*y;
    if (remaining <= 0) return 0;
    const cross = x*dy - y*dx;
    return sign * remaining / (1 + focus*cross*cross + sign*(x*dx + y*dy));
}

// The vector worker reconstructs this field from the same pulls the GPU sees.
export class StylusField implements Operation, Displacement {
    readonly deposit = null;
    readonly newBaseColor = null;
    get displacement() { return this; }
    readonly blocks: {start: number; end: number; left: number; top: number; right: number; bottom: number}[] = [];

    constructor(readonly pulls: Pull[]) {
        for (let start = 0; start < pulls.length; start += 16) {
            const end = Math.min(start+16, pulls.length);
            let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
            for (let i = start; i < end; i++) {
                const p = pulls[i];
                left = Math.min(left, p.x-p.radius);
                top = Math.min(top, p.y-p.radius);
                right = Math.max(right, p.x+p.radius);
                bottom = Math.max(bottom, p.y+p.radius);
            }
            this.blocks.push({start, end, left, top, right, bottom});
        }
    }

    atPoint(point: Vec2) { return this.move(point, 1); }
    inverseAtPoint(point: Vec2) { return this.move(point, -1); }

    private move(point: Vec2, sign: number) {
        let {x, y} = point;
        const count = this.blocks.length;
        for (let b = sign > 0 ? 0 : count-1; b >= 0 && b < count; b += sign) {
            const block = this.blocks[b];
            if (x < block.left || x > block.right || y < block.top || y > block.bottom) continue;
            const {start, end} = block;
            for (let i = sign > 0 ? start : end-1; i >= start && i < end; i += sign) {
                const p = this.pulls[i];
                const f = p.radius * pullFactor((x-p.x)/p.radius, (y-p.y)/p.radius, p.dx, p.dy, p.focus, sign);
                x += p.dx*f;
                y += p.dy*f;
            }
        }
        return new Vec2(x-point.x, y-point.y);
    }
}

export default class StylusStroke extends StylusField {
    readonly points: Vec2[];
    readonly pressures: number[];

    constructor(points: Vec2[], readonly radius = 48, readonly strength = 90, readonly sharpness = 4,
                pressures?: number[]) {
        if (!Array.isArray(points) || points.length < 2 || points.length > 8193 ||
            !points.every(p => p instanceof Vec2 && Number.isFinite(p.x) && Number.isFinite(p.y)) ||
            ![radius, strength, sharpness].every(Number.isFinite) || radius <= 0 || radius > 10000 ||
            strength <= 0 || strength > 150 || sharpness < 0 || sharpness > 10 ||
            (pressures !== undefined && (!Array.isArray(pressures) || pressures.length !== points.length ||
                !pressures.every(p => Number.isFinite(p) && p >= 0 && p <= 1)))) {
            throw new TypeError("Invalid stylus path, pressure or settings.");
        }
        const weights = pressures ?? points.map(() => 1);
        const pulls: Pull[] = [];
        for (let i = 1; i < points.length; i++) {
            const a = points[i-1], delta = points[i].sub(a);
            const length = delta.length();
            if (!Number.isFinite(length)) throw new RangeError("Invalid stylus segment.");
            if (length < 1e-6) continue;
            // Limit the normalized pull to 0.6 so it cannot fold the field.
            const steps = Math.ceil(length / (radius * 0.4));
            if (pulls.length + steps > 8192) throw new RangeError("Stylus stroke too long. Split it into shorter strokes.");
            for (let j = 0; j < steps; j++) {
                const t = (j + 0.5) / steps;
                const pressure = weights[i-1]*(1-t) + weights[i]*t;
                const scale = strength/100 * pressure / (radius*steps);
                if (scale*length < 1e-10) continue;
                const dx = delta.x*scale, dy = delta.y*scale;
                pulls.push({x: a.x + delta.x*t, y: a.y + delta.y*t, radius, dx, dy,
                    focus: sharpness*sharpness / (dx*dx + dy*dy)});
            }
        }
        super(pulls);
        this.points = points.map(p => p.copy());
        this.pressures = weights.slice();
    }
}
