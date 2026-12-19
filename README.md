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
