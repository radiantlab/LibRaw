// Drive browser-smoke.html in headless Chromium and fail the job if the browser
// build does not run. Exists because the browser link configuration has no
// static check: INVOKE_RUN left on, or FS/callMain not exported, produces a
// module that links cleanly and is unusable.
import { chromium } from "playwright";

// dcraw_emu returns 2 for an unreadable input, native and wasm alike.
const EXPECTED_EXIT_CODE = 2;

const browser = await chromium.launch();
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("PAGEERROR:", e.message));

await page.goto("http://127.0.0.1:8731/index.html");
await page
  .waitForFunction(() => window.__smoke !== undefined, null, { timeout: 120000 })
  .catch(() => {});

console.log(await page.evaluate(() => document.getElementById("log").textContent));
const r = await page.evaluate(() => window.__smoke);
await browser.close();

const fail = (msg) => {
  console.error(`::error::${msg}`);
  process.exitCode = 1;
};

if (!r || !r.ok) {
  fail("dcraw_emu did not run in the browser build");
  if (r && r.error) {
    fail(r.error);
    // An abort escapes callMain as a RuntimeError rather than returning, so
    // this is the shape the missing -fexceptions regression takes here.
    if (/Aborted|RuntimeError/.test(r.error)) {
      fail("aborted rather than returning -- exception handling is not linked in");
    }
  }
  process.exit(1);
}
if (r.code !== EXPECTED_EXIT_CODE) {
  fail(`exit code was ${r.code}, expected ${EXPECTED_EXIT_CODE}`);
}
if (process.exitCode) process.exit(1);

console.log(
  `browser build OK: rejected bad input with exit ${r.code}, ` +
    `heap peaked at ${r.peakMiB} MiB`,
);
