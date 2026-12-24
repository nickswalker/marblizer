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
