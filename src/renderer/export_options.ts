export type Format = "png" | "jpeg" | "svg" | "svgz";
export interface ExportOptions {
    width: number;
    height: number;
    format: Format;
    fit: "contain" | "cover";
    transparent: boolean;
    samples: 1 | 4;
    paper: boolean;
    pigment: boolean;
    print: boolean;
    detail: "compact" | "full";
}
export interface ExportJob {
    source: [number, number];
    data: Float32Array;
    count: number;
    base: [number, number, number];
    options: ExportOptions;
}
export type ExportResult = {progress: number} | {blob: Blob} | {error: string};

export function frame([w, h]: [number, number], {width, height, fit}: ExportOptions) {
    const scale = (fit === "cover" ? Math.max : Math.min)(width / w, height / h);
    return {scale, x: (width - w * scale) / 2, y: (height - h * scale) / 2};
}
