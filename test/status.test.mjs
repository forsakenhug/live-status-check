import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { checkStatus } from "../check-status.mjs";
const { chromium } = await import(process.env.STATUS_PLAYWRIGHT || "playwright");
let browser;
before(async () => { browser = await chromium.launch({ channel: "msedge" }); });
after(async () => { await browser?.close(); });
async function run(test, { html, next, urgency = "polite", message = "Saved" }) {
  const page = await browser.newPage();
  test.after(() => page.close());
  await page.setContent('<button>Trigger</button>'+html);
  await page.evaluate(source => { document.querySelector("button").addEventListener("click", () => {
    const s = document.querySelector("#status");
    if (source === "set") s.textContent = "Saved";
    if (source === "clearSync") { s.textContent = ""; s.textContent = "Saved"; }
    if (source === "clearFrame") {
      s.textContent = "";
      requestAnimationFrame(() => requestAnimationFrame(() => { s.textContent = "Saved"; }));
    }
    if (source === "error") { s.textContent = "Error"; s.dataset.kind = "error"; }
    if (source === "replace") { const copy = s.cloneNode(); copy.textContent = "Saved"; s.replaceWith(copy); }
  }); }, next);
  return checkStatus(page, { selector: "#status", trigger: () => page.getByRole("button").click(),
    urgency, message, timeout: 600 });
}
const status = text => '<p id="status" role="status" aria-live="polite">'+text+'</p>';
test("ordinary success in existing polite status", async t => assert.equal((await run(t, {html:status(""),next:"set"})).pass,true));
test("same message without a gap", async t => assert.equal((await run(t, {html:status("Saved"),next:"set"})).error,"no-separate-frame-for-repeat"));
test("same-task clear/set is not a frame boundary", async t => assert.equal((await run(t, {html:status("Saved"),next:"clearSync"})).error,"no-separate-frame-for-repeat"));
test("repeated status with separate rendered states", async t => assert.equal((await run(t, {html:status("Saved"),next:"clearFrame"})).pass,true));
test("StageSheet-like shared polite status fails assertive policy", async t => assert.equal((await run(t, {html:status(""),next:"error",message:"Error",urgency:"assertive"})).error,"wrong-urgency"));
test("role alert meets assertive policy", async t => assert.equal((await run(t, {html:'<p id="status" role="alert"></p>',next:"error",message:"Error",urgency:"assertive"})).pass,true));
test("replacing a registered region is reported", async t => assert.equal((await run(t, {html:status(""),next:"replace"})).error,"region-replaced-or-removed"));
