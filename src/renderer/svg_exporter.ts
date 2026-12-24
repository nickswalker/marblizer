import {CurveField, Drop} from "./curve_field.js";
import {decodeOperations} from "./gpu/op_buffer.js";
import {ExportJob, frame} from "./export_options.js";
import Color from "../models/color.js";

// Approximate a polyline span by a segment or a quadratic passing through
// its midpoint. Check every vertex and bound the quadratic's deviation
// between vertices. Subdivide failed spans without recursive stack growth.
function outline(drop: Drop, tolerance: number): string {
    const points = drop.points;
    const n = points.length;
    const coord = (x: number) => tolerance ? Math.round(x * 1000) / 1000 : x;
    const pair = (i: number) => coord(points[i].x) + " " + coord(points[i].y);
    const path = ["M" + pair(0)];
    if (!tolerance || n < 4) {
        for (let i = 1; i < n; i++) path.push("L" + pair(i));
        return path.join("") + "Z";
    }
    const spans = [[0, n - 1]];
    while (spans.length) {
        const [start, end] = spans.pop()!;
        const a = points[start], b = points[end];
        const mid = (start + end) >> 1;
        const steps = end - start;
        const dx = b.x - a.x, dy = b.y - a.y;
        const t = (mid - start) / steps;
        let fitted = false;
        for (const curve of [false, true]) {
            if (curve && steps < 3) break;
            const qx = curve ? (points[mid].x - a.x - t * dx) / (t * (1 - t)) : 0;
            const qy = curve ? (points[mid].y - a.y - t * dy) / (t * (1 - t)) : 0;
            const limit = tolerance - Math.hypot(qx, qy) / (4 * steps * steps);
            if (limit <= 0) continue;
            let i = start + 1;
            for (; i < end; i++) {
                const u = (i - start) / steps;
                const ex = a.x + u * dx + u * (1 - u) * qx - points[i].x;
                const ey = a.y + u * dy + u * (1 - u) * qy - points[i].y;
                if (ex*ex + ey*ey > limit*limit) break;
            }
            if (i === end) {
                const command = curve ? "Q" + coord((a.x+b.x+qx)/2) + " " + coord((a.y+b.y+qy)/2) + " " : "L";
                path.push(command + pair(end));
                fitted = true;
                break;
            }
        }
        if (!fitted) spans.push([mid, end], [start, mid]);
    }
    return path.join("") + "Z";
}

export async function exportSVG(job: ExportJob, progress: (fraction: number) => void) {
    const {options, source, data, count} = job;
    const {width, height, transparent, print, detail} = options;
    const {scale, x, y} = frame(source, options);
    const field = new CurveField(new Color(...job.base));
    field.applyOperations(decodeOperations(data, count));
    progress(0.4);
    const length = (px: number) => print ? (px/300) + "in" : String(px);
    const parts = [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${length(width)}" height="${length(height)}" viewBox="0 0 ${width} ${height}">`,
        transparent ? "" : `<rect width="100%" height="100%" fill="${field.baseColor.toHexString()}"/>`,
        `<svg x="${x}" y="${y}" width="${source[0]*scale}" height="${source[1]*scale}" viewBox="0 0 ${source.join(" ")}" overflow="hidden">`,
    ];
    for (let i = 0; i < field.drops.length; i++) {
        const drop = field.drops[i];
        const d = outline(drop, detail === "full" ? 0 : Math.min(0.1, 0.2 / scale));
        if (/NaN|Infinity/.test(d)) throw new Error("Invalid vector coordinates.");
        parts.push(`<path fill="${drop.color.toHexString()}" d="${d}"/>`);
        progress(0.4 + 0.55 * (i+1)/field.drops.length);
    }
    parts.push("</svg></svg>");
    const svg = new Blob(parts, {type: "image/svg+xml"});
    if (options.format === "svg") return svg;
    return new Response(svg.stream().pipeThrough(new CompressionStream("gzip"))).blob();
}
