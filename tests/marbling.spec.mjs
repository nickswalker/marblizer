import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {test, expect} from "@playwright/test";

test.beforeEach(async ({page}) => {
    await page.route("https://**/*", route => route.abort());
    // Exercise the vector preview even on machines with GPU support.
    await page.addInitScript(() => Object.defineProperty(navigator, "gpu", {value: undefined}));
    await page.goto("/");
    await expect(page.locator(".marbling-render-layer")).toBeVisible();
});

async function expectHistory(page, length) {
    await expect.poll(() => page.evaluate(() =>
        JSON.parse(localStorage.getItem("marblizer:draft:v1"))?.operations.length ?? 0
    )).toBe(length);
}

async function preview(page) {
    await page.mouse.move(650, 350);
    return page.locator(".marbling-ink-preview-overlay").evaluate(async canvas => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return canvas.toDataURL();
    });
}

test("incremental preview matches replay after undo, redo and reload", async ({page}) => {
    await page.mouse.click(300, 300);
    await expectHistory(page, 1);
    const first = await preview(page);
    await page.mouse.click(380, 340);
    await expectHistory(page, 2);
    const second = await preview(page);
    expect(second).not.toBe(first);
    await page.locator(".undo").click();
    expect(await preview(page)).toBe(first);
    await page.locator(".redo").click();
    expect(await preview(page)).toBe(second);
    await page.reload();
    expect(await preview(page)).toBe(second);
    await page.locator(".undo").click();
    await expectHistory(page, 1);
});

test("editor loads on demand, executes a batch and retains edits", async ({page}) => {
    const editor = page.locator(".cm-content");
    await expect(editor).toHaveCount(0);
    await page.locator(".show-script-editor").click();
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText("return [300,400].map(x => new InkDropOperation(new Vec2(x,300),30,colorSets[0][0]));");
    await page.locator(".run-button").click();
    await expectHistory(page, 2);
    await page.keyboard.press("s");
    await expect(editor).toBeVisible();
    await expect(editor).toContainText("300,400");
    await page.locator("#operations-input .close-button").click();
    await expect(editor).toBeHidden();
});

test("help dialog renders fully and keeps its close button visible while scrolling", async ({page}) => {
    await page.locator(".help").click();
    const dialog = page.locator("marbling-help-dialog");
    // The last shortcut and the About section come after static icons in the template.
    await expect(dialog.locator(".shortcut")).toHaveCount(19);
    await expect(dialog.locator(".shortcut").filter({hasText:"Stylus"})).toContainText("P");
    const about = dialog.locator(".about");
    await about.scrollIntoViewIfNeeded();
    await expect(about).toBeInViewport();
    await expect(dialog.locator(".close")).toBeInViewport({ratio: 1});
    await dialog.locator(".close").click();
    await expect(dialog.locator(".pane")).toBeHidden();
});

async function runScript(page, source) {
    await page.locator(".show-script-editor").click();
    await page.locator('input[type="file"]').setInputFiles({
        name: "example.js", mimeType: "text/javascript", buffer: Buffer.from(source),
    });
    await expect(page.locator(".cm-content")).toContainText(source.trim().split("\n")[0]);
    await page.locator(".run-button").click();
}

test("sample the edge and restore a scatter as one undo step", async ({page}) => {
    await runScript(page, `const edge = new Vec2(this.canvasWidth - 0.1, this.canvasHeight - 0.1);
const [color, outside] = await this.colorsAt([edge, new Vec2(-1, 0)]);
if (!color || color.a !== 1 || outside !== null) throw Error("Sampling failed");
return [new ScatterOperation([
    {center: new Vec2(100, 100), radius: 10, color: this.foregroundColor},
    {center: new Vec2(200, 200), radius: 10, color}
])];`);
    await expectHistory(page, 1);
    await page.reload();
    await runScript(page, `const scatter = this.history.pop();
const actual = await this.colorAt(new Vec2(100, 100));
if (!(scatter instanceof ScatterOperation) || scatter.drops.length !== 2 ||
    actual.toHexString() !== scatter.drops[0].color.toHexString()) throw Error("Restore failed");
return [new ChangeBaseColorOperation(actual)];`);
    await expectHistory(page, 2);
    await page.locator(".undo").click();
    await page.locator(".undo").click();
    await expectHistory(page, 0);
});

test("reject an invalid batch before committing any of it", async ({page}) => {
    await page.mouse.click(300, 300);
    await expectHistory(page, 1);
    const alert = page.waitForEvent("dialog").then(async dialog => {
        await dialog.accept();
        return dialog.message();
    });
    await runScript(page, `return [new ChangeBaseColorOperation(this.foregroundColor),
    new InkDropOperation(new Vec2(5, 10), -1, this.foregroundColor)];`);
    expect(await alert).toContain("index 1");
    await expectHistory(page, 1);
});

test("preview and load a comb pattern from the example picker", async ({page}) => {
    await page.locator(".show-script-editor").click();
    await page.locator(".examples-button").click();
    const previews = page.locator(".example img");
    await expect(previews).toHaveCount(10);
    await expect.poll(() => previews.evaluateAll(images => images.every(image => image.naturalWidth > 0))).toBe(true);
    await page.locator(".example").filter({hasText: "Nonpareil"}).click();
    await expect(page.locator(".cm-content")).toContainText("Nonpareil study");
    await expectHistory(page, 0);
});

test("custom wave settings survive draft replay", async ({page}) => {
    await runScript(page, `const wave = {wavelength: 28, amplitude: -6, phase: Math.PI/2};
return [
    new InkDropOperation(new Vec2(300, 300), 70, this.foregroundColor),
    new WavyLineTine(Vec2.zero(), new Vec2(900, 0), 1, 1, 4000, wave)
];`);
    await expectHistory(page, 2);
    // Firefox can dispatch a final pointerout when the editor closes.
    await page.mouse.move(550, 300);
    await expect.poll(async () => {
        await preview(page);
        return page.locator(".marbling-ink-preview-overlay").evaluate(canvas =>
            canvas.getContext("2d").getImageData(300, 300, 1, 1).data[3]);
    }).toBe(255);
    const rippled = await preview(page);
    await page.reload();
    expect(await preview(page)).toBe(rippled);
    await page.locator(".undo").click();
    expect(await preview(page)).not.toBe(rippled);
});

test("nested dialogs dismiss one at a time and keep shortcuts off the canvas", async ({page}) => {
    await page.mouse.click(300, 300);
    await expectHistory(page, 1);
    await page.keyboard.press("s");
    const editor = page.locator("#operations-input");
    await expect(editor).toBeVisible();
    await expect(editor.locator(".cm-content")).toBeFocused();
    await page.keyboard.type("abc");
    await page.keyboard.press("ControlOrMeta+z");
    await expectHistory(page, 1);
    const examples = editor.locator(".examples-button");
    await examples.focus();
    await page.keyboard.press("Enter");
    const picker = page.getByRole("dialog", {name: "Load example"});
    await expect(picker).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await expect(examples).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    await page.locator(".help").click();
    await page.keyboard.press("v");
    await expect(page.locator(".drop-tool")).toHaveAttribute("aria-pressed", "true");
    await page.mouse.click(4, 4);
    await expect(page.locator("marbling-help-dialog .pane")).toBeHidden();
    await expectHistory(page, 1);
});

test("tool settings follow the selected tool across layout changes and scrolling", async ({page}) => {
    await page.emulateMedia({reducedMotion: "reduce"});
    const tool = page.locator(".circular-tine-tool");
    const panel = page.locator("#tool-parameters");
    const toolbar = page.locator("#marbling-tools");
    const strip = page.locator("#toolbar-layout");
    await tool.click();
    await expect(tool).toHaveAttribute("aria-pressed", "true");
    await expect(panel).toBeVisible();
    await expect.poll(async () => {
        const box = await panel.boundingBox();
        return Math.round((await toolbar.boundingBox()).x - box.x - box.width);
    }).toBe(8);
    await page.setViewportSize({width: 320, height: 640});
    await expect(panel).toBeInViewport({ratio: 1});
    await expect.poll(async () => {
        const box = await panel.boundingBox();
        return Math.round((await strip.boundingBox()).y - box.y - box.height);
    }).toBe(8);
    await strip.evaluate(el => el.scrollLeft = 240);
    await expect.poll(async () => Math.round((await panel.boundingBox()).x)).toBe(8);
    await page.mouse.click(100, 200);
    await expect(panel).toBeVisible();
    await tool.click();
    await expect(panel).toBeHidden();
    await page.keyboard.press("f");
    await expect(page.locator(".show-field")).toHaveAttribute("aria-pressed", "true");
});

test.describe("touch controls", () => {
    test.use({hasTouch: true, viewport: {width: 320, height: 640}});

    test("tap to adjust a parameter, draw and open the narrow editor", async ({page}) => {
        const panel = page.locator("#tool-parameters");
        const increase = panel.getByRole("button", {name: "Increase radius"});
        const value = panel.locator(".stepper-row:visible .value").first();
        const initial = await value.textContent();
        await increase.tap();
        await expect(value).not.toHaveText(initial);
        await page.touchscreen.tap(160, 220);
        await expectHistory(page, 1);
        await expect(panel).toBeVisible();
        await page.locator(".show-script-editor").tap();
        const editor = page.locator("#operations-input");
        await expect(editor.locator(".close-button")).toBeInViewport({ratio: 1});
        await editor.locator(".close-button").tap();
        await expect(editor).toBeHidden();
    });
});

async function downloadFile(page, name) {
    const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", {name, exact: true}).click(),
    ]);
    return readFile(await download.path());
}

test("project restores Ottoman colors and editable history after rejecting a bad file", async ({page}) => {
    await page.locator(".palettes").click();
    await page.getByLabel("Paper color").selectOption("paper");
    await expect(page.locator(".paint").first()).toHaveAccessibleName("Lahore indigo");
    await page.getByRole("button", {name: "Ottoman"}).click();
    await page.mouse.click(400, 400);
    await expectHistory(page, 2);
    await page.locator(".files").click();
    const buffer = await downloadFile(page, "Save project");
    const project = JSON.parse(buffer);
    expect(project.canvas).toEqual([1000, 800]);
    expect(project.palette.recent).toEqual(["#2b3b5e","#9e2134","#e7b43b","#6e7c56","#f6f2e8"]);
    expect(project.operations[0].c).toBe(project.palette.background);
    await page.keyboard.press("Escape");
    await page.mouse.click(500, 400);
    await expectHistory(page, 3);
    await page.locator(".files").click();
    const input = page.locator('marbling-file-dialog input[type=file]');
    const file = {name: "painting.marblizer.json", mimeType: "application/json", buffer};
    project.operations[1].r = -1;
    await input.setInputFiles({...file, buffer: Buffer.from(JSON.stringify(project))});
    await expect(page.getByRole("alert")).toContainText("Could not open");
    await expectHistory(page, 3);
    page.once("dialog", d => d.accept());
    await input.setInputFiles(file);
    await expectHistory(page, 2);
    await page.reload();
    await page.locator(".files").click();
    expect(JSON.parse(await downloadFile(page, "Save project"))).toEqual(JSON.parse(buffer));
    await page.keyboard.press("Escape");
    await page.locator(".undo").click();
    await expectHistory(page, 1);
    await page.locator(".undo").click();
    await expect(page.locator("#colors .background")).toHaveValue("#dcd2d2");
    await page.locator(".redo").click();
    await expect(page.locator("#colors .background")).toHaveValue("#f2ead8");
});

test("transparent custom PNG and compressed vector download", async ({page}) => {
    await page.mouse.click(500, 400);
    await page.locator(".files").click();
    await page.getByRole("combobox", {name: "Size"}).selectOption("custom");
    await page.getByLabel("width", {exact:true}).fill("600");
    await page.getByLabel("Transparent background").check();
    await page.getByRole("button", {name:"Prepare PNG"}).click();
    const png = await downloadFile(page, "Download PNG");
    expect(await page.evaluate(async data => {
        const img = new Image();
        img.src = "data:image/png;base64," + data;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        return [img.width, img.height, ...[0,300].map(x => ctx.getImageData(x,240,1,1).data[3])];
    }, png.toString("base64"))).toEqual([600,480,0,255]);
    await page.getByLabel("Format").selectOption("svgz");
    await page.getByRole("button", {name:"Prepare SVGZ"}).click();
    const xml = gunzipSync(await downloadFile(page, "Download SVGZ")).toString();
    expect(xml).toContain("<path");
    expect(xml).not.toContain("NaN");
});

test("tool hints follow hover, focus and keyboard selection", async ({page}) => {
    const tool = page.getByRole("button", {name: "Wavy tine", exact: true});
    const tip = page.getByRole("tooltip");
    await expect(tool.locator("kbd")).toBeVisible();
    await expect(tool).toHaveAttribute("aria-keyshortcuts", "W");
    await tool.hover();
    await expect(tip).toContainText("in waves");
    await page.keyboard.press("Escape");
    await expect(tip).toHaveCount(0);
    await page.mouse.move(100, 100);
    // WebKit can skip buttons in its default Tab order.
    await page.keyboard.press("Tab");
    await tool.focus();
    await expect(tip).toContainText("Wavy tine");
    await page.keyboard.press("w");
    await expect(page.locator(".active-tool-name")).toHaveText("Wavy tine");
    await page.setViewportSize({width: 375, height: 700});
    await expect(tool.locator("kbd")).toBeHidden();
    await page.locator(".vortex-tool").click();
    await expect(page.locator(".active-tool-name")).toHaveText("Vortex");
    await expect(page.locator(".tool-hint")).toBeVisible();
});

test("stylus pulls ink locally, previews a curve and replays as one stroke", async ({page}) => {
    await page.mouse.click(300, 300);
    await page.keyboard.press("p");
    await expect(page.locator(".active-tool-name")).toHaveText("Stylus");
    await expect(page.locator("#tool-parameters .stepper-row:visible")).toHaveCount(3);
    await page.mouse.move(335,300);
    await page.mouse.down();
    await page.mouse.move(385,300,{steps:8});
    await page.mouse.move(410,315,{steps:4});
    const pixel = () => page.locator(".marbling-ink-preview-overlay").evaluate(c =>
        [...c.getContext("2d").getImageData(370,300,1,1).data]);
    await expect.poll(pixel).toEqual([137,25,32,255]);
    await page.mouse.up();
    await expectHistory(page, 2);
    const last = () => page.evaluate(() => JSON.parse(localStorage.getItem("marblizer:draft:v1")).operations.at(-1));
    const stroke = await last();
    expect(stroke.t).toBe("stylus");
    expect(stroke.points.length).toBeGreaterThanOrEqual(3);
    await page.reload();
    expect(await last()).toEqual(stroke);
    await page.locator(".undo").click();
    await expectHistory(page, 1);
    await page.locator(".redo").click();
    await expectHistory(page, 2);
    await page.locator(".stylus-tool").click();
    await page.mouse.move(300,300);
    await page.mouse.down();
    await page.mouse.move(980,300);
    await page.mouse.up();
    await expectHistory(page, 2);
    await runScript(page, `const stroke = this.history.at(-1);
const p = new Vec2(340,301);
const q = p.add(stroke.atPoint(p));
const color = await this.colorAt(new Vec2(370,300));
if (stroke instanceof StylusStroke && color.toHexString()==="#891920" &&
    q.add(stroke.inverseAtPoint(q)).sub(p).length()<0.001 &&
    stroke.atPoint(new Vec2(340,420)).length()===0)
    return [new ChangeBaseColorOperation(color)];
return [];`);
    await expectHistory(page, 3);
});

test("scripted pressure controls pull strength and restores from a project", async ({page}) => {
    await runScript(page, `const points = [new Vec2(300,300),new Vec2(340,310),new Vec2(385,350)];
const light = new StylusStroke(points, 50, 90, 3, [0.1,0.2,0.3]);
const heavy = new StylusStroke(points, 50, 90, 3);
if (heavy.atPoint(points[0]).length() <= light.atPoint(points[0]).length()) return [];
return [new InkDropOperation(points[0],40,this.foregroundColor), light];`);
    await expectHistory(page, 2);
    await page.locator(".files").click();
    const buffer = await downloadFile(page, "Save project");
    expect(JSON.parse(buffer).operations[1].pressures).toEqual([0.1,0.2,0.3]);
    page.once("dialog", d => d.accept());
    await page.locator('marbling-file-dialog input[type=file]').setInputFiles({
        name: "stroke.marblizer.json", mimeType: "application/json", buffer,
    });
    await expect(page.locator("marbling-file-dialog dialog")).toBeHidden();
    await page.locator(".files").click();
    expect(JSON.parse(await downloadFile(page, "Save project"))).toEqual(JSON.parse(buffer));
});

test("pen pressure samples survive lift and pointer cancellation discards a stroke", async ({page, browserName}) => {
    test.skip(browserName !== "chromium", "Pen input simulation uses Chromium's device protocol");
    const session = await page.context().newCDPSession(page);
    const pen = (type, x, force) => session.send("Input.dispatchMouseEvent", {
        type, x, y: 300, pointerType: "pen", force, button: "left", buttons: type === "mouseReleased" ? 0 : 1,
    });
    await page.mouse.click(300,300);
    await page.keyboard.press("p");
    await pen("mousePressed", 310, 0.25);
    await pen("mouseMoved", 345, 0.75);
    await pen("mouseReleased", 370, 0);
    await expectHistory(page, 2);
    const stroke = await page.evaluate(() => JSON.parse(localStorage.getItem("marblizer:draft:v1")).operations[1]);
    expect(stroke.pressures).toEqual([0.25,0.75,0.75]);
    await page.mouse.move(340,300);
    await page.mouse.down();
    await page.mouse.move(360,350);
    await page.locator("#workspace").dispatchEvent("pointercancel", {pointerId: 1, pointerType: "mouse"});
    await page.mouse.up();
    await expectHistory(page, 2);
});

test("floating desktop controls fit a laptop and both cancel drags", async ({page}) => {
    await page.setViewportSize({width: 1280, height: 720});
    const drawing = page.locator("#marbling-tools");
    const actions = page.locator("#options");
    for (const panel of [drawing, actions]) {
        await expect(panel).toBeInViewport({ratio: 1});
        expect(await panel.evaluate(el => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)).toBe(true);
        const box = await panel.boundingBox();
        await page.mouse.move(500,350);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width/2,box.y + box.height/2);
        await expect(panel).toHaveClass(/drag-cancel-target/);
        await page.mouse.up();
        await expect(panel).not.toHaveClass(/drag-cancel-target/);
        await expectHistory(page,0);
    }
    await page.mouse.click(500,350);
    await expectHistory(page,1);
    await drawing.locator(".undo").click();
    await expectHistory(page,0);
    await actions.locator(".files").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button",{name:"Save project"})).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(actions.locator(".files")).toBeFocused();
});

test.describe("tablet toolbars", () => {
    test.use({hasTouch:true, viewport:{width:701,height:640}});
    test("settings stay clear of the action bar and merge into a single strip on mobile", async ({page}) => {
        await page.locator(".spatter-tool").tap();
        const settings = page.locator("#tool-parameters");
        const actions = page.locator("#options");
        await expect.poll(async () => {
            const a = await actions.boundingBox(), b = await settings.boundingBox();
            return a.y + a.height <= b.y || a.x + a.width <= b.x;
        }).toBe(true);
        await page.setViewportSize({width:375,height:660});
        const strip = page.locator("#toolbar-layout");
        await expect(strip).toBeInViewport({ratio:1});
        await strip.locator(".files").tap();
        await expect(page.getByRole("button",{name:"Save project"})).toBeVisible();
    });
});

test("Ink and Paper keep equal toolbar insets and distinct undo behavior", async ({page}) => {
    await page.setViewportSize({width: 1024, height: 640});
    const bar = page.locator("#marbling-tools");
    const bounds = await bar.boundingBox();
    expect(bounds.width).toBe(60);
    const first = await bar.locator(".drop-tool").boundingBox();
    const last = await bar.locator(".redo").boundingBox();
    expect([first.x - bounds.x, first.y - bounds.y,
        bounds.x + bounds.width - first.x - first.width,
        bounds.y + bounds.height - last.y - last.height]).toEqual([8,8,8,8]);

    const ink = page.getByLabel("Ink", {exact:true});
    const paper = page.getByLabel("Paper", {exact:true});
    await ink.hover();
    await expect(page.getByRole("tooltip")).toContainText("next drops");
    await ink.fill("#008877");
    await expectHistory(page, 0);
    await paper.hover();
    await expect(page.getByRole("tooltip")).toContainText("undo");
    await paper.fill("#ffffee");
    await expectHistory(page, 1);
    await bar.locator(".undo").click();
    await expect(paper).toHaveValue("#dcd2d2");
    await expect(ink).toHaveValue("#008877");

    await page.setViewportSize({width: 375, height: 700});
    await paper.scrollIntoViewIfNeeded();
    for (const picker of [ink, paper]) {
        const box = await picker.boundingBox();
        expect([box.width, box.height]).toEqual([44,44]);
    }
});

test.describe("Turkish localization", () => {
    test.use({locale: "tr-TR"});

    test("language follows the browser until changed and preserves the drawing", async ({page}) => {
        const root = page.locator("html");
        await expect(root).toHaveAttribute("lang", "tr");
        await expect(page.locator(".drop-tool")).toHaveAccessibleName("Boya damlası");
        await expect(page.locator("#tool-parameters .label").first()).toHaveText("Yarıçap");
        await page.mouse.click(300, 300);
        await expectHistory(page, 1);
        await page.getByTitle("Yardım").click();
        const help = page.locator("marbling-help-dialog");
        await expect(help.getByRole("combobox")).toHaveValue("tr");
        await help.getByRole("combobox").selectOption("en");
        await expect(help.getByText("Keyboard shortcuts")).toBeVisible();
        await help.getByRole("button", {name: "Close"}).click();
        await expect(root).toHaveAttribute("lang", "en");
        await expect(page.locator(".drop-tool")).toHaveAccessibleName("Ink drop");
        await page.locator(".undo").click();
        await expectHistory(page, 0);
        await page.reload();
        await expect(root).toHaveAttribute("lang", "en");
        await expect(page.locator(".help")).toHaveAttribute("title", "Help");
    });

    test("localizes palettes, exports and example scripts", async ({page}) => {
        await page.locator(".palettes").click();
        await expect(page.locator(".paint").first()).toHaveAccessibleName("Lahor çivit");
        await expect(page.getByRole("button", {name: "Osmanlı"})).toBeVisible();
        await page.keyboard.press("Escape");
        await page.locator(".files").click();
        await expect(page.getByRole("button", {name: "PNG hazırla"})).toBeVisible();
        await page.keyboard.press("Escape");
        await page.locator(".show-script-editor").click();
        await page.getByTitle("Örnek yükle").click();
        await expect(page.getByText("Lale · Serbest biz çalışması")).toBeVisible();
    });
});

test("switching to Turkish keeps the selected tool and unsaved script", async ({page}) => {
    await page.locator(".show-script-editor").click();
    const editor = page.locator(".cm-content");
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText("return []; // draft");
    await page.locator("#operations-input .close-button").click();
    await page.locator(".spatter-tool").click();
    await page.locator(".help").click();
    const help = page.locator("marbling-help-dialog");
    await help.getByRole("combobox").selectOption("tr");
    await help.getByRole("button", {name: "Kapat"}).click();
    await expect(page.locator(".spatter-tool")).toHaveAccessibleName("Serpme");
    await expect(page.locator("#tool-parameters .label").first()).toHaveAttribute("title", "Damlaların serpildiği alanın yarıçapı.");
    await page.getByTitle("Betik düzenleyici").click();
    await expect(editor).toContainText("return []; // draft");
});
