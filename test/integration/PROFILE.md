# Integration suite profile

`npm run test:integration:profile` runs the suite with
[`timeline-reporter.mjs`](./timeline-reporter.mjs), which prints when each test
and suite started and how long it took. Time in a suite that its tests don't
cover is its `before`/`after` hooks. Set `TIMELINE_OUT=file.jsonl` to also get
the rows as JSON lines.

## Now: 8.8–10.7s (2026-11-28)

Four runs after three changes: the two test files run in parallel (they
already used their own tabs), the hide suite waits for the thread's controls
instead of sleeping 1.5s (they render within ~100ms of the thread, suggested
replies included), and mouse input brings its tab to the front first, so a
parallel file's tab can't swallow the hover.

The wall time is now the features file. Its biggest test is the permalink
test (~4.5s: open a read thread, then a cold load of the copied link). The
hide file (~6.2s, mostly two cold tabs and opening a thread) runs alongside
it.

| Run | Total | features | hide settings |
| --- | ----- | -------- | ------------- |
| 1   | 9.5s  | 9.3s     | 5.3s          |
| 2   | 10.1s | 9.9s     | 5.0s          |
| 3   | 8.8s  | 8.6s     | 5.2s          |
| 4   | 10.7s | 10.5s    | 5.3s          |

Follow-up hardening, after a run hung for hours and one in about six failed
the permalink pair: `openTab` gives up on a tab that hasn't loaded in 30s,
`before` hooks time out after 90s (`--test-timeout` doesn't cover hooks),
`openGmail` reloads a tab whose list hasn't rendered in 10s, and `click`/`hover`
wait up to 3s for their element, because Gmail re-renders the thread header
just after opening it and the permalink button is briefly gone. Ten runs after
a browser restart then passed in 8.7–11.9s.

Both files open and search for a read thread. Sharing one would save nothing
now, since they run at the same time in separate processes.

## Baseline, one file at a time (2026-11-28)

Three runs against live Gmail, from Chrome for Testing on a remote Intel Mac,
with DevTools tunneled over SSH: **15.9–18.3s**, the slowest right after a
browser restart. Typical run:

```
 0s        2         4         6         8        10        12        14       16s
 |---------|---------|---------|---------|---------|---------|---------|--------|
 [features] before: open a Gmail tab               ██ 1.5s
   loading status, footer (3 tests)                ▌ 0.5s
   copy permalink                                   ███████████ 5.7s
   tooltip on hover                                            █ 0.7s
   contact card copy                                            ▌ 0.4s
 [hide settings] before: 2 tabs, read thread, 1.5s sleep          ████████████ 6.4s
   10 hide probes                                                            ▏ 0.3s
```

| Where the time goes                                             | Time  | Share |
| --------------------------------------------------------------- | ----- | ----- |
| Cold Gmail tab loads (each suite's `before`, the permalink tab) | ~7.0s | 44%   |
| `openReadThread` (search, then open a result), twice            | ~4.0s | 25%   |
| Fixed `sleep(1500)` in the hide suite's `before`                | 1.5s  | 9%    |
| Clicking, copying and asserting in the feature tests            | ~2.6s | 16%   |
| The 10 hide probes                                              | 0.3s  | 2%    |

Measured on their own: a cold `openGmail` tab takes 2.3–2.4s once the browser
is warm (4.0s for the first after a restart), two in parallel take 2.3–2.9s,
and `openReadThread` takes 1.8–2.2s. The two test files run one after the
other (`--test-concurrency=1`) although each uses its own tabs.
