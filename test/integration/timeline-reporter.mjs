// node:test reporter that prints a timeline of the integration run: when each
// test and suite started (ms since the run began) and how long it took.
// Suite time not covered by its tests is its before/after hooks.
// Test files run in parallel, and node:test holds back a file's results until
// the file it is streaming finishes, so every duration is exact but the start
// times of the later file can show up late.
//
//   npm run test:integration:profile
//   TIMELINE_OUT=timeline.jsonl npm run test:integration:profile  # also as JSON lines
//
// Only names, status and timings are recorded, never error messages: those can
// quote mailbox data (an assertion on a copied address, a skipped thread).
import { appendFileSync, writeFileSync } from "node:fs";

const out = process.env.TIMELINE_OUT;
const t0 = Date.now();
if (out) writeFileSync(out, "");

export default async function* timeline(source) {
  let failed = 0;
  for await (const { type, data } of source) {
    if (type !== "test:pass" && type !== "test:fail") continue;
    const end = Date.now() - t0;
    const dur = Math.round(data.details?.duration_ms ?? 0);
    const status = type === "test:fail" ? "fail" : data.skip ? "skip" : "pass";
    if (status === "fail" && data.details?.type !== "suite") failed++;
    const row = {
      name: data.name,
      file: data.file?.split("/").pop(),
      nesting: data.nesting,
      suite: data.details?.type === "suite",
      status,
      start: end - dur,
      dur,
    };
    if (out) appendFileSync(out, JSON.stringify(row) + "\n");
    const indent = "  ".repeat(row.nesting);
    yield `${String(row.start).padStart(7)}ms +${String(dur).padStart(6)}ms  ${indent}${status} ${row.name}\n`;
  }
  yield `total ${Date.now() - t0}ms, ${failed} failed\n`;
  if (failed) process.exitCode = 1;
}
