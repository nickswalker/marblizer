# Marblizer

An interactive paper marbling web app. [Try it](https://marblizer.nickwalker.us).

* Various marbling operations with interactive controls
* Real time preview and rendering
* Scriptable with object oriented JS API

Implements the approach from [Lu et. al.](https://www.computer.org/csdl/mags/cg/2012/06/mcg2012060026-abs.html).

## Language

Marblizer uses Turkish when the browser’s primary language is Turkish and English otherwise.
Choose **English** or **Türkçe** at the top of **Help / Yardım** to override this setting on the current browser.
Switching languages preserves your drawing and script. JavaScript API names stay in English.

## Example gallery

Press **S** to open the editor. **Load example** puts a pattern in the editor
without changing the canvas. **Run** appends the returned operations to your
drawing. Start with a blank canvas to reproduce the previews. The book button
opens the API reference. Only run scripts you trust, since they run as JavaScript
in the page.

| Suminagashi | Nonpareil | Bouquet |
|:---:|:---:|:---:|
| ![Fine charcoal rings drifting across ivory paper](media/images/examples/suminagashi.webp) | ![Teal and scarlet bands combed into scallops](media/images/examples/nonpareil.webp) | ![Staggered fans of red, gold and cobalt](media/images/examples/bouquet.webp) |
| **Stones / Agate** | **French curl** | **Fancy / Fantasy** |
| ![Blue and sage stones with cream flecks](media/images/examples/agate.webp) | ![Ochre and plum spirals](media/images/examples/french-curl.webp) | ![Sea green and ivory folds](media/images/examples/fantasy.webp) |
| **Peacock fans** | **Concentric circles** | **Tutorial** |
| ![Turquoise plumes with a gold eye](media/images/examples/peacock.webp) | ![Nested slate blue discs](media/images/examples/circles.webp) | ![Layered ink pulled into arcs from both sides](media/images/examples/tutorial.webp) |

The [example scripts](src/scripting/example_scripts.ts) include studies of
[suminagashi](https://oab.lib.utah.edu/artist_book_term/suminagashi/),
[nonpareil](https://libnews.umn.edu/2017/12/hidden-beauty-ordinary-books-part-2/)
and [French curl](https://libguides.bodleian.ox.ac.uk/lmh/bookbindings).
Bouquet, Stones / Agate and Fancy / Fantasy take their palettes and shapes from
[University of Minnesota Libraries’ marbled endpapers](https://libnews.umn.edu/2017/12/hidden-beauty-ordinary-books-part-2/).
Try changing `teeth` in Bouquet or `seed` in either thrown pattern.

## Freehand stylus

![Scarlet tulip pulled from nested drops with the stylus](media/images/examples/tulip.webp)

Place a drop with **D**, then press **P** and drag from just inside its edge
to pull out a petal. Radius controls how far the pull reaches. Increase
strength to carry more ink along the path, or sharpness to narrow the tip.
A pressure-sensitive pen adjusts the strength as you draw. Mouse and touch
use the selected strength throughout. Undo removes the whole stroke.

Load **Tulip · Freehand stylus** in the example gallery to see how to build
a flower. In a script, pass a path of points, radius in pixels, strength
in percent, sharpness (0–10) and optional pressure samples (0–1).

```js
const center = new Vec2(this.canvasWidth / 2, this.canvasHeight / 2);
const path = [[0,-30], [10,-70], [35,-115]].map(([x,y]) => center.add(new Vec2(x,y)));
return [
    new InkDropOperation(center, 55, this.foregroundColor),
    new StylusStroke(path, 48, 110, 3, [1, 0.9, 0.65]),
];
```

## Colors

The **Ink** circle sets the color for your next drops. The folded **Paper**
swatch changes the color beneath the ink. Undo reverses a paper change.

Open the palette button to try eight five-color sets and 26 named colors.
Choose **Keep current** to preserve your paper color, or select **Ebru paper**
or **Ebru water** before choosing a set. You can also use any individual
color for ink or paper. Gall water is an opaque swatch here.

## Save and export

The folder button opens **Save & export**. Save a `.marblizer.json` project
to reopen the drawing with its original canvas dimensions, swatches and
undo history. Projects contain drawing operations. Save script source
separately in the editor.

For a quick snapshot use **Quick PNG**. For a larger image, select a format
and size in **Save & export**, then choose **Prepare** and **Download**.
Marblizer replays the drawing at the target resolution. Large jobs can take
longer without WebGPU and can be cancelled during preparation.

- **PNG and JPEG** support 4× sampling, paper fibers and pigment grain.
  Choose A4, A3 or US Letter for 300 dpi, then fit the whole canvas or crop
  to fill the sheet. PNG also supports transparency.
- **SVG and SVGZ** preserve editable paths and support transparency. Use
  compact curves for smaller files or all points for maximum detail.
  SVGZ is a gzip-compressed SVG. The preview shows the framing using a
  raster rendering, so fine details may differ from the exported paths.

## Scripting API

Scripts can use `await` to sample the existing drawing before returning new ink.
This example samples the center, then draws a halo of that color in one undo step.

```js
const center = new Vec2(this.canvasWidth / 2, this.canvasHeight / 2);
const color = await this.colorAt(center);
const drops = [];
for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    const offset = new Vec2(Math.cos(angle), Math.sin(angle)).scale(80);
    drops.push({center: center.add(offset), radius: 5, color});
}
return [new ScatterOperation(drops)];
```

## Development

Run the local server and rebuild on changes with

    npm ci
    npm run dev

Use `npm run type-check` to check TypeScript and `npm run build` to build the site.
The main script loads the editor on demand. Deploy the entire `dist/` directory
so the browser can fetch shared modules and both workers.

### Browser tests

Install the Playwright browsers once, then run the tests in Chromium, Firefox and WebKit.

    npx playwright install chromium firefox webkit
    npm test

The tests use the vector renderer to compare incremental previews with full replays.
