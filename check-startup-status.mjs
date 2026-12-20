/** In two isolated contexts, check visible text before JS and through startup. */
export async function checkStartupStatus(browser, { url, selector, message, readySelector, timeout = 5000 }) {
  if (![url, selector, message, readySelector].every(s => typeof s === "string" && s.trim()) ||
      !Number.isInteger(timeout) || timeout < 100 || timeout > 30_000) {
    throw new TypeError("Invalid startup status probe options");
  }
  const normalized = message.trim().replace(/\s+/g, " ");
  const staticContext = await browser.newContext({ javaScriptEnabled: false });
  const snapshot = (page) => page.evaluate(sel => {
    const els = document.querySelectorAll(sel);
    if (els.length !== 1) return null;
    const el = els[0], css = getComputedStyle(el);
    if (!el.getClientRects().length || css.visibility !== "visible") return null;
    return el.innerText.trim().replace(/\s+/g, " ");
  }, selector);
  try {
    const page = await staticContext.newPage();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout });
    const initial = await snapshot(page);
    if (initial !== normalized) return { pass: false, error: "initial-text-mismatch", initial };
  } finally {
    await staticContext.close();
  }
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.addInitScript(({ selector, normalized }) => {
      const probe = { frames: 0, mismatch: null };
      window.__startupStatusCheck = probe;
      const sample = () => {
        const els = document.querySelectorAll(selector);
        const el = els.length === 1 ? els[0] : null;
        const visible = el?.getClientRects().length && getComputedStyle(el).visibility === "visible";
        if (visible || probe.frames) {
          probe.frames++;
          const actual = visible ? el.innerText.trim().replace(/\s+/g, " ") : null;
          if (actual !== normalized && !probe.mismatch) probe.mismatch = { actual };
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    }, { selector, normalized });
    await page.goto(url, { waitUntil: "domcontentloaded", timeout });
    try {
      await page.locator(readySelector).waitFor({ state: "attached", timeout });
    } catch (error) {
      if (error.name !== "TimeoutError") throw error;
      return { pass: false, error: "startup-marker-timeout" };
    }
    const hydrated = await snapshot(page);
    const observed = await page.evaluate(() => window.__startupStatusCheck);
    if (observed.mismatch) return { pass: false, error: "startup-frame-mismatch", ...observed.mismatch };
    if (hydrated !== normalized) return { pass: false, error: "hydrated-text-mismatch", hydrated };
    return { pass: true, frames: observed.frames };
  } finally {
    await context.close();
  }
}
