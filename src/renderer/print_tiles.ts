import {ExportJob, frame} from "./export_options.js";
import {colorAt} from "./gpu/backmap.js";
import {MARBLING_WGSL} from "./gpu/marbling_shader.js";

export const tileSize = 256;

// The base is transparent here so pigment can be distinguished even when
// the user paints in the same color as the background.
const printShader = MARBLING_WGSL + /* wgsl */ `
@fragment
fn printTile(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
    let p = position.xy + u.checkpoint.yz;
    if (u.checkpoint.w < 2.0) { return colorAt(p / u.dpr); }
    let sum = colorAt((p + vec2(-0.25, -0.25)) / u.dpr)
            + colorAt((p + vec2( 0.25, -0.25)) / u.dpr)
            + colorAt((p + vec2(-0.25,  0.25)) / u.dpr)
            + colorAt((p + vec2( 0.25,  0.25)) / u.dpr);
    return sum / 4.0;
}`;

// Reuse the live renderer's inverse maps, bypassing its screen-sized checkpoints.
async function gpuTiles(job: ExportJob) {
    const adapter = await (navigator as any).gpu?.requestAdapter();
    if (!adapter || job.data.byteLength > adapter.limits.maxStorageBufferBindingSize) return null;
    const device = await adapter.requestDevice();
    const module = device.createShaderModule({code: printShader});
    const format = "rgba8unorm";
    const pipeline = await device.createRenderPipelineAsync({
        layout: "auto", vertex: {module, entryPoint: "vs"},
        fragment: {module, entryPoint: "printTile", targets: [{format}]},
    });
    const ops = device.createBuffer({size: Math.max(64, job.data.byteLength), usage: 0x80 | 8}); // storage, copy dst
    if (job.count) device.queue.writeBuffer(ops, 0, job.data);
    const uniforms = device.createBuffer({size: 48, usage: 0x40 | 8});
    const dummy = device.createTexture({size: [1,1], format, usage: 4});
    const bindGroup = device.createBindGroup({layout: pipeline.getBindGroupLayout(0), entries: [
        {binding: 0, resource: {buffer: uniforms}}, {binding: 1, resource: {buffer: ops}},
        {binding: 2, resource: device.createSampler()}, {binding: 3, resource: dummy.createView()},
    ]});
    const target = device.createTexture({size: [tileSize, tileSize], format, usage: 16 | 1});
    const buffer = device.createBuffer({size: tileSize*tileSize*4, usage: 1 | 8});
    const params = new Float32Array(12);
    new Uint32Array(params.buffer)[2] = job.count;
    const {scale, x, y} = frame(job.source, job.options);
    params[3] = scale;
    params[11] = job.options.samples;
    return async (left: number, top: number, width: number, height: number) => {
        params[9] = left - x;
        params[10] = top - y;
        device.queue.writeBuffer(uniforms, 0, params);
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({colorAttachments: [{
            view: target.createView(), loadOp: "clear", storeOp: "store", clearValue: [0,0,0,0],
        }]});
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.setScissorRect(0, 0, width, height);
        pass.draw(3);
        pass.end();
        encoder.copyTextureToBuffer({texture: target}, {buffer, bytesPerRow: tileSize*4}, [width, height]);
        device.queue.submit([encoder.finish()]);
        await buffer.mapAsync(1);
        const pixels = new Uint8Array(buffer.getMappedRange()).slice();
        buffer.unmap();
        return pixels;
    };
}

// Premultiplied RGBA, with a fixed row stride even at the right edge.
function cpuTiles(job: ExportJob) {
    const {scale, x, y} = frame(job.source, job.options);
    const clear: [number,number,number] = [0,0,0];
    const offsets = job.options.samples === 1 ? [0.5] : [0.25, 0.75];
    return (left: number, top: number, width: number, height: number) => {
        const pixels = new Uint8ClampedArray(tileSize*tileSize*4);
        for (let j = 0; j < height; j++) {
            for (let i = 0; i < width; i++) {
                let red = 0, green = 0, blue = 0, alpha = 0;
                for (const dy of offsets) for (const dx of offsets) {
                    const c = colorAt((left+i+dx-x)/scale, (top+j+dy-y)/scale, job.data, job.count, clear);
                    if (c === clear) continue;
                    red += c[0]; green += c[1]; blue += c[2]; alpha += 255;
                }
                const k = 4*(j*tileSize+i);
                pixels[k] = red/job.options.samples;
                pixels[k+1] = green/job.options.samples;
                pixels[k+2] = blue/job.options.samples;
                pixels[k+3] = alpha/job.options.samples;
            }
        }
        return pixels;
    };
}

export async function tileRenderer(job: ExportJob) {
    try {
        const render = await gpuTiles(job);
        if (render) return render;
    } catch (error) {
        console.warn("GPU unavailable for export, using CPU.", error);
    }
    return cpuTiles(job);
}
