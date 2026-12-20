# Live Status Check

A small Playwright helper for checking whether an existing live region exposes the
expected message and urgency. It also flags a repeated identical message that
never has a distinct animation-frame sample between the two occurrences.

Copy `check-status.mjs` into a repository with Playwright, then:

```js
import { checkStatus } from "./check-status.mjs";

const result = await checkStatus(page, {
  selector: "#save-error",
  trigger: () => page.getByRole("button", { name: "Save" }).click(),
  message: "Could not save",
  urgency: "assertive",
});

expect(result, JSON.stringify(result)).toMatchObject({ pass: true });
```

For a repeat, leave the first copy visible before calling the helper for the
second action. Point the selector at a single region already in the page.
Run in a foreground-capable browser context, since background tabs may throttle
animation frames. The default observation window is one second and can be changed.

This **does not tell you whether a screen reader spoke**. It samples DOM text
and basic visibility once per animation frame and checks the region's explicit
`aria-live` value or the implicit value of `status`, `alert`, or `log`.
It intentionally doesn't inspect arbitrary ancestors for roles, platform
accessibility events, or speech output. Use actual assistive technology for those.

## Run the fixture tests

With Node.js, Microsoft Edge and Playwright available, run `node --test`.
Tests can import an existing Playwright installation via an absolute module URL
in `STATUS_PLAYWRIGHT`. No browser or package is installed by the helper.

The fixtures cover the shared polite region and same-message assignment reported
in [StageSheet #45](https://github.com/Nawato/stagesheet/issues/45). The tests run
in Edge on small HTML fixtures; they do not run StageSheet or a screen reader.

## Check a status through page startup

For server-rendered pages, use `check-startup-status.mjs` to check the
expected status in an isolated no-JavaScript context, then after the app's
explicit startup marker in a fresh JavaScript context.

```js
import { checkStartupStatus } from "./check-startup-status.mjs";

const result = await checkStartupStatus(browser, {
  url: "http://127.0.0.1:3000/en",
  selector: "#park-status",
  message: "Open with restrictions",
  readySelector: 'html[data-hydrated="true"]',
});
expect(result, JSON.stringify(result)).toMatchObject({ pass: true });
```

Use a deterministic server fixture: the two navigations must receive the same
status. Give the probe a CSS selector that identifies a single element
containing only the status text, and a marker your app sets when it finishes
initial rendering. The JavaScript run also samples DOM text once per
animation frame after the status first appears, and reports the first
different or missing sampled value. The returned frame count can be zero
on a very fast startup. It does not observe speech, pixel visibility, HTTP
cache freshness, later polling, or changes between sampled frames.

The Windows Edge fixtures cover a correct initial status, JS-only
correction, stale startup frames, a missing startup marker, and an incorrect
final status. They do not run the Retiro website or a screen reader.
