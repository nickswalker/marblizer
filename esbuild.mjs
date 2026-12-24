import {build, context} from "esbuild";

// Split the editor out of the main module. The workers use classic scripts.
const bundles = [
    {entryPoints: ["src/index.ts"], format: "esm", splitting: true},
    {entryPoints: ["src/renderer/worker/curve_worker.ts", "src/renderer/export_worker.ts", "src/ui/vector_field_worker.ts"]},
];

await Promise.all(bundles.map(async bundle => {
    const options = {
        ...bundle, bundle: true, outdir: "dist", minify: true, sourcemap: true, logLevel: "info",
    };
    if (process.argv.includes("--watch")) {
        const ctx = await context(options);
        await ctx.watch();
    } else {
        await build(options);
    }
}));
