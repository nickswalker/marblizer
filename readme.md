# Marblizer

An interactive paper marbling web app. [Try it](https://marblizer.nickwalker.us).

* Various marbling operations with interactive controls
* Real time preview and rendering
* Scriptable with object oriented JS API

Implements the approach from [Lu et. al.](https://www.computer.org/csdl/mags/cg/2012/06/mcg2012060026-abs.html).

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
