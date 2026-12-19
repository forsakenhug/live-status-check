/** Observe DOM states once per animation frame. This does not observe speech. */
export async function checkStatus(page, { selector, trigger, message, urgency, timeout = 1000 }) {
  if (!selector || typeof trigger !== "function" || !message ||
      !["polite", "assertive"].includes(urgency) || !Number.isInteger(timeout) ||
      timeout < 100 || timeout > 5000) throw new TypeError("Invalid status probe options");
  const probe = await page.evaluateHandle(({ selector, message, urgency, timeout }) => {
    const originals = document.querySelectorAll(selector);
    if (originals.length !== 1) return { finish: () => ({ pass: false, error: "region-not-unique-at-start" }) };
    const initial = originals[0];
    const normalize = s => s.trim().replace(/\s+/g, " ");
    const expected = normalize(message);
    const repeated = normalize(initial.textContent) === expected;
    let observedGap = false;
    let result = null;
    let frame, timer;
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    const complete = value => { result = value; cancelAnimationFrame(frame); clearTimeout(timer); resolve(value); };
    const observe = () => {
      const matches = document.querySelectorAll(selector);
      if (matches.length !== 1 || matches[0] !== initial) {
        complete({ pass: false, error: "region-replaced-or-removed" });
        return;
      }
      const text = normalize(initial.textContent);
      if (text !== expected) observedGap = true;
      if (text === expected && (!repeated || observedGap)) {
        const role = initial.getAttribute("role");
        const actual = initial.getAttribute("aria-live") ??
          ({ status: "polite", alert: "assertive", log: "polite" }[role] ?? null);
        const hidden = !!initial.closest('[hidden],[inert],[aria-hidden="true"]') ||
          !initial.getClientRects().length || getComputedStyle(initial).visibility !== "visible";
        complete({ pass: actual === urgency && !hidden, message: text, urgency: actual,
          error: hidden ? "region-hidden" : actual !== urgency ? "wrong-urgency" : null, repeated, observedGap });
        return;
      }
      frame = requestAnimationFrame(observe);
    };
    timer = setTimeout(() => complete({ pass: false, error: repeated
      ? "no-separate-frame-for-repeat" : "message-not-observed", repeated, observedGap }), timeout);
    frame = requestAnimationFrame(observe);
    return { finish: () => result ?? promise, stop: () => complete({ pass: false, error: "stopped" }) };
  }, { selector, message, urgency, timeout });
  try {
    await trigger();
    return await probe.evaluate(state => state.finish());
  } finally {
    await probe.evaluate(state => state.stop?.()).catch(() => {});
    await probe.dispose();
  }
}
