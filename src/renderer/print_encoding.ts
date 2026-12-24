// PNG bands share one deflate stream. Only compressed bytes accumulate.
const encoder = new TextEncoder();
const crcTable = Uint32Array.from({length: 256}, (_, i) => {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    return c;
});

function chunk(name: string, data: Uint8Array) {
    const bytes = new Uint8Array(data.length + 12);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, data.length);
    bytes.set(encoder.encode(name), 4);
    bytes.set(data, 8);
    let crc = 0xffffffff;
    for (let i = 4; i < bytes.length - 4; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    view.setUint32(bytes.length - 4, ~crc);
    return bytes;
}

export function pngWriter(width: number, height: number, print: boolean) {
    const header = new Uint8Array(13);
    new DataView(header.buffer).setUint32(0, width);
    new DataView(header.buffer).setUint32(4, height);
    header.set([8, 6], 8);
    const parts = [new Uint8Array([137,80,78,71,13,10,26,10]), chunk("IHDR", header)];
    if (print) {
        const density = new Uint8Array(9);
        const dpi = Math.round(300 / 0.0254);
        for (const offset of [0, 4]) new DataView(density.buffer).setUint32(offset, dpi);
        density[8] = 1;
        parts.push(chunk("pHYs", density));
    }
    const stream = new CompressionStream("deflate");
    const done = stream.readable.pipeTo(new WritableStream({
        write(data) { parts.push(chunk("IDAT", data)); },
    }));
    const writer = stream.writable.getWriter();
    return {
        async append(pixels: Uint8ClampedArray) {
            const stride = width * 4;
            const rows = new Uint8Array(pixels.length + pixels.length / stride);
            for (let i = 0; i < pixels.length; i += stride) {
                const offset = i + i/stride;
                rows[offset] = 1; // Sub filter
                for (let j = 0; j < stride; j++) {
                    rows[offset+1+j] = pixels[i+j] - (j < 4 ? 0 : pixels[i+j-4]);
                }
            }
            await writer.write(rows);
        },
        async finish() {
            await writer.close();
            await done;
            parts.push(chunk("IEND", new Uint8Array(0)));
            return new Blob(parts, {type: "image/png"});
        },
    };
}

export async function jpeg(canvas: OffscreenCanvas, print: boolean) {
    const blob = await canvas.convertToBlob({type: "image/jpeg", quality: 0.94});
    if (blob.type !== "image/jpeg") throw new Error("JPEG encoding unavailable.");
    if (!print) return blob;
    // Set JFIF density in dots/inch, preserving any encoder-specific thumbnail.
    const header = new Uint8Array(await blob.slice(0, 20).arrayBuffer());
    if (header[3] === 0xe0 && String.fromCharCode(...header.slice(6, 11)) === "JFIF\0") {
        header.set([1, 1, 44, 1, 44], 13);
        return new Blob([header, blob.slice(20)], {type: blob.type});
    }
    const jfif = new Uint8Array([255,224,0,16,74,70,73,70,0,1,1,1,1,44,1,44,0,0]);
    return new Blob([blob.slice(0, 2), jfif, blob.slice(2)], {type: blob.type});
}
