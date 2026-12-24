import {ExportJob, ExportResult, frame} from "./export_options.js";
import {tileRenderer, tileSize} from "./print_tiles.js";
import {pngWriter, jpeg} from "./print_encoding.js";
import {exportSVG} from "./svg_exporter.js";

function send(result: ExportResult) {
    self.postMessage(result);
}

// Stable sheet coordinates keep the grain continuous across tile boundaries.
function grain(x: number, y: number) {
    let v = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) & 255)/255 - 0.5;
}

async function raster(job: ExportJob) {
    const {width, height, transparent, paper, pigment, print, format} = job.options;
    const {x, y} = frame(job.source, job.options);
    const render = await tileRenderer(job);
    const png = format === "png" ? pngWriter(width, height, print) : null;
    const canvas = png ? null : new OffscreenCanvas(width, height);
    const ctx = canvas?.getContext("2d");
    if (!png && !ctx) throw new Error("JPEG canvas unavailable. Try PNG.");
    let last = 0;
    for (let top = 0; top < height; top += tileSize) {
        const rows = Math.min(tileSize, height-top);
        const band = new Uint8ClampedArray(width * rows * 4);
        for (let left = 0; left < width; left += tileSize) {
            const cols = Math.min(tileSize, width-left);
            const tile = await render(left, top, cols, rows);
            for (let j = 0; j < rows; j++) {
                for (let i = 0; i < cols; i++) {
                    const u = left+i, v = top+j;
                    const src = 4*(j*tileSize+i), dst = 4*(j*width+u);
                    const inside = u+0.5 >= x && u+0.5 < width-x && v+0.5 >= y && v+0.5 < height-y;
                    const a = inside ? tile[src+3]/255 : 0;
                    if (transparent && !a) continue;
                    const fiber = paper ? 15*grain(u,v) + 8*grain(u>>3,v) + 5*grain(u,v>>2) : 0;
                    const ink = pigment && a ? 22*grain(v,u) + 12*grain(u>>1,v>>1) : 0;
                    for (let c = 0; c < 3; c++) {
                        const color = a ? tile[src+c]/a + ink : 0;
                        const mixed = transparent ? color : color*a + job.base[c]*(1-a);
                        band[dst+c] = mixed + fiber - (paper ? c*3 : 0);
                    }
                    band[dst+3] = transparent ? a*255 : 255;
                }
            }
            if (performance.now() - last > 75) {
                send({progress: 0.94 * (top + rows*(left+cols)/width)/height});
                last = performance.now();
            }
        }
        if (png) await png.append(band);
        else ctx!.putImageData(new ImageData(band, width, rows), 0, top);
    }
    send({progress: 0.96});
    return png ? png.finish() : jpeg(canvas!, print);
}

self.onmessage = async ({data}: MessageEvent<ExportJob>) => {
    try {
        const vector = data.options.format.startsWith("svg");
        const blob = await (vector ? exportSVG(data, progress => send({progress})) : raster(data));
        send({blob});
    } catch (e) {
        send({error: e instanceof Error ? e.message : String(e)});
    }
};
