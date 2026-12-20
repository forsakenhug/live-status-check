import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { checkStartupStatus } from "../check-startup-status.mjs";
const { chromium } = await import(process.env.STATUS_PLAYWRIGHT || "playwright");
let browser;
let server;
let origin;
const fixtures = {
  stable: `<p id="status">Open   now</p><script>document.body.dataset.ready="yes";</script>`,
  client: `<p id="status">Loading</p><script>status = "Open now"; document.querySelector("p").innerText=status; document.body.dataset.ready="yes";</script>`,
  flash: `<p id="status">Open now</p><script>
    const p=document.querySelector("p");
    p.innerText="Closed";
    requestAnimationFrame(() => requestAnimationFrame(() => {
      p.innerText="Open now";
      document.body.dataset.ready="yes";
    }));</script>`,
  missing: `<p id="status">Open now</p>`,
  wrong: `<p id="status">Open now</p><script>document.querySelector("p").innerText="Closed";document.body.dataset.ready="yes";</script>`,
};
before(async () => {
  server = createServer((req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end(fixtures[req.url.slice(1)] ?? "");
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({channel:"msedge"});
});
after(async () => {
  await browser?.close();
  await new Promise(resolve => server?.close(resolve));
});
const run = name => checkStartupStatus(browser, {
  url: origin + "/" + name, selector:"#status", message:"Open now",
  readySelector:'body[data-ready="yes"]', timeout: 900,
});
test("same visible status before JS and at startup mark", async () => assert.equal((await run("stable")).pass, true));
test("JS-only correct text cannot compensate for stale HTML", async () => assert.deepEqual(await run("client"), {
  pass:false, error:"initial-text-mismatch", initial:"Loading",
}));
test("a wrong frame cannot be hidden by the correct final text", async () => assert.deepEqual(await run("flash"), {
  pass:false, error:"startup-frame-mismatch", actual:"Closed",
}));
test("a required readiness marker cannot quietly go missing", async () => assert.deepEqual(await run("missing"), {
  pass:false, error:"startup-marker-timeout",
}));
test("fails unchanged wrong hydrated text whether or not a frame elapsed", async () => {
  const result=await run("wrong");
  assert.equal(result.pass,false);
  assert.match(result.error,/^(startup-frame-mismatch|hydrated-text-mismatch)$/);
});
