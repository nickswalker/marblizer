///<reference path=".d.ts"/>
import {t, onLanguageChange, localizePage} from "./i18n.js";
import "./ui/icons.js";
import Vec2 from "./models/vector.js";
import {getParameterByName} from "./parse_query_string.js";
import UserProgram from "./scripting/user_program.js";
import {InteractiveCurveRenderer} from "./renderer/curve_renderer.js";
import WebGPURenderer from "./renderer/gpu/webgpu_renderer.js";
import WorkerCurveRenderer, {supportsOffscreenCanvas} from "./renderer/worker/worker_curve_renderer.js";
import MarblingUI from "./ui/ui.js";
import {loadCompositionDraft} from "./composition_storage.js";
import CompositionController from "./composition_controller.js";

type VectorRenderer = InteractiveCurveRenderer | WorkerCurveRenderer;
type Renderer = VectorRenderer | WebGPURenderer;

addEventListener('DOMContentLoaded', async function () {
    let marblingWorkspace = document.getElementById("workspace")!;
    let toolsPane = document.getElementById("tools")!;
    let optionsPane = document.getElementById("toolbar-layout")!;
    let colorsPane = document.getElementById("colors")!;
    let operationsInput = document.getElementById("operations-input")!;
    let parametersPane = document.getElementById("tool-parameters")!;
    let ui = new MarblingUI(marblingWorkspace, toolsPane, optionsPane, colorsPane, operationsInput, parametersPane);

    localizePage();

    // The vector renderer is always available and acts as the fallback. It
    // runs in a Worker (off the main thread) when the browser supports
    // transferring canvas control there, falling back to the main-thread
    // implementation otherwise. The WebGPU renderer is used when the browser
    // supports it; all backends implement the same MarblingRenderer interface
    // so the UI is agnostic to which is active.
    const vector: VectorRenderer = supportsOffscreenCanvas()
        ? new WorkerCurveRenderer(marblingWorkspace, "/dist/renderer/worker/curve_worker.js")
        : new InteractiveCurveRenderer(marblingWorkspace);
    let gpu: WebGPURenderer | null = null;
    try {
        gpu = await WebGPURenderer.create(marblingWorkspace);
    } catch (e) {
        console.info("WebGPU unavailable, using the vector renderer.", e instanceof Error ? e.message : e);
    }

    let active: Renderer = gpu != null ? gpu : vector;
    const composition = new CompositionController(active, ui.colorPane);
    composition.onStateChanged((added) => {
        ui.syncHistoryControls();
        ui.inkPreviewOverlay.resync(composition.getHistory(), added);
    });
    ui.inkPreviewOverlay.setGpuRenderer(gpu);
    ui.inkPreviewOverlay.setEnabled(active !== gpu);

    // Hide whichever backend is not active (both canvases overlay the
    // workspace). Uses visibility rather than display: the vector canvas's
    // control is transferred to a Worker via transferControlToOffscreen(),
    // and some browsers stop compositing a display:none canvas's
    // off-thread-rendered frames even after it's shown again; visibility
    // keeps the canvas's rendering layer alive while still hiding it.
    vector.displayCanvas.style.visibility = active === vector ? "visible" : "hidden";
    if (gpu != null) {
        gpu.displayCanvas.style.visibility = active === gpu ? "visible" : "hidden";
    }

    ui.delegate = composition;

    function sizeAll() {
        vector.setSize(window.innerWidth, window.innerHeight);
        if (gpu != null) {
            gpu.setSize(window.innerWidth, window.innerHeight);
        }
        ui.size = new Vec2(window.innerWidth, window.innerHeight);
    }

    sizeAll();
    window.onresize = sizeAll;

    // Backend toggle button (in the options pane). Shown only when WebGPU is
    // available; switching replays the operation history into the target so
    // both renderers show the same image.
    const backendButton = document.querySelector(".toggle-renderer") as HTMLElement | null;

    function updateBackendButton() {
        if (backendButton == null || gpu == null) {
            return;
        }
        const onGpu = active === gpu;
        backendButton.setAttribute("aria-pressed", String(onGpu));
        backendButton.title = onGpu
            ? t("Rendering backend: GPU (WebGPU) — click to switch to the vector renderer")
            : t("Rendering backend: vector — click to switch to the GPU (WebGPU) renderer");
    }

    function switchTo(target: Renderer) {
        if (target === active) {
            return;
        }
        active.displayCanvas.style.visibility = "hidden";
        target.displayCanvas.style.visibility = "visible";
        active = target;
        ui.inkPreviewOverlay.setEnabled(active !== gpu);
        composition.setRenderer(active);
        updateBackendButton();
    }

    if (backendButton != null && gpu != null) {
        backendButton.style.display = "";
        backendButton.onclick = () => switchTo(active === gpu ? vector : gpu!);
        onLanguageChange(updateBackendButton);
    }

    const parameter = getParameterByName("p");
    if (parameter != null && confirm(t("Execute passed in program?"))) {
        const decompressed = LZString.decompressFromEncodedURIComponent(parameter);
        if (decompressed != null) {
            try {
                const program = new UserProgram(decompressed);
                const result = await program.execute(new Vec2(window.innerWidth, window.innerHeight), {
                    history: composition.getHistory(),
                    foregroundColor: ui.colorPane.currentColor,
                    backgroundColor: ui.colorPane.backgroundColor,
                    getColorsAt: (points) => composition.getColorsAt(points),
                });
                composition.applyOperations(result);
            } catch (error) {
                alert(error);
                return;
            }
        }
        const gc = (window as any).goatcounter;
        if (gc?.count) gc.count({ path: "marblizer.shared-script-load", event: true });
    } else if (parameter == null) {
        const draft = loadCompositionDraft();
        if (draft != null && draft.operations.length > 0) {
            composition.restore(draft);
        }
    }

});
