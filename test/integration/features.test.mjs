// End-to-end checks for the features the extension adds. These copy to the
// system clipboard.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { openTab } from "./cdp.mjs";
import {
  assertBrowser,
  HOOK_TIMEOUT,
  copiedText,
  openGmail,
  openReadThread,
  openSearch,
  waitFor,
} from "./gmail.mjs";

describe("features", () => {
  let page;
  before(async () => {
    await assertBrowser();
    page = await openGmail("#inbox");
  }, HOOK_TIMEOUT);
  after(() => page?.close());

  test("loading status follows the load and finishes with the splash", async () => {
    const status = await waitFor(
      page,
      `(() => { const s = document.querySelector("#loading #bg-load-status");
        return s?.dataset.phase === "done" && {
          splash: getComputedStyle(document.getElementById("loading")).display,
          progress: document.getElementById("nlpt").style.getPropertyValue("--bg-progress"),
        }; })()`,
      "loading status to reach done",
      5000,
    );
    assert.deepEqual(status, { splash: "none", progress: "100" });
  });

  // Runs first, while the tab is still on the inbox.
  test("footer activity sits on one line at the right edge", async () => {
    await waitFor(
      page,
      `document.querySelector("[role=contentinfo]")?.textContent.includes("Last account activity")`,
      "footer activity",
    );
    const box = await page.evaluate(`(() => {
      const footer = document.querySelector("[role=contentinfo]");
      footer.scrollIntoView({ block: "end" });
      const leaf = [...footer.querySelectorAll("div")].find(
        (e) => !e.children.length && e.textContent.startsWith("Last account activity"));
      const line = leaf.parentElement.getBoundingClientRect();
      const f = footer.getBoundingClientRect();
      return { gapRight: Math.round(f.right - line.right), height: Math.round(line.height),
        lineHeight: Math.round(leaf.getBoundingClientRect().height) };
    })()`);
    assert.ok(
      box.gapRight < 40,
      `activity is ${box.gapRight}px from the right edge`,
    );
    assert.ok(
      box.height <= box.lineHeight * 1.5,
      `activity wraps (${box.height}px tall)`,
    );
  });

  test("footer stays at the bottom of a short list", async () => {
    // A query that matches nothing gives an empty list, whatever the mailbox.
    await page.evaluate(`location.hash = "#section_query/bgfooterprobezzq"`);
    const gap = await waitFor(
      page,
      `(() => {
        const sc = [...document.querySelectorAll(".aeJ")].find((e) => e.offsetParent);
        const f = sc?.querySelector("[role=contentinfo]");
        return f?.offsetParent && sc.getBoundingClientRect().bottom - f.getBoundingClientRect().bottom;
      })()`,
      "footer in the empty list",
    );
    // Gmail's own footer margin is 16px; without the fix the gap is the
    // unused height of the pane.
    assert.ok(gap <= 24, `footer is ${Math.round(gap)}px above the bottom`);
    await page.evaluate(`location.hash = "#inbox"`);
  });

  test("copy permalink copies a link that opens the same thread", async () => {
    await openReadThread(page);
    const subject = await page.evaluate(
      `document.querySelector("h2[data-legacy-thread-id]").textContent`,
    );
    await page.click("button.bg-permalink");
    const link = await copiedText(page, "#all/");
    assert.match(
      link,
      /^https:\/\/mail\.google\.com\/mail\/\?authuser=[^#]+#all\/[0-9a-f]+$/,
    );

    // A cold load in a fresh tab is what a pasted link gets; /u/<email>/ 404ed here.
    const fresh = await openTab(link);
    try {
      const opened = await waitFor(
        fresh,
        `document.querySelector("h2[data-legacy-thread-id]")?.textContent`,
        "thread from permalink",
      );
      assert.equal(opened, subject);
    } finally {
      await fresh.close();
    }
  });

  test("permalink button shows a Gmail-style tooltip on hover", async () => {
    const button = await page.hover("button.bg-permalink");
    const tip = await waitFor(
      page,
      `(() => { const t = document.querySelector(".bg-tooltip[data-visible]");
        return t && { text: t.textContent, bottom: t.getBoundingClientRect().bottom }; })()`,
      "tooltip",
      3000,
    );
    assert.equal(tip.text, "Copy permalink");
    assert.ok(tip.bottom <= button.top, "tooltip sits above the button");
  });

  test("contact card copy button copies the sender's address", async (t) => {
    const email = await page.evaluate(
      `document.querySelector("[role=main] span[email]")?.getAttribute("email")`,
    );
    assert.ok(email, "sender address on the open thread");
    await openSearch(page, `from:${email}`);
    const hasCard = await waitFor(
      page,
      `document.querySelector("span.DQ")`,
      "contact card",
      3000,
    ).catch(() => false);
    if (!hasCard) return t.skip(`Gmail showed no contact card for ${email}`);

    await waitFor(
      page,
      `document.querySelector("button.bg-copy-email")`,
      "copy email button",
    );
    await page.click("button.bg-copy-email");
    assert.equal(await copiedText(page, email), email);
    assert.ok(
      !(await page.evaluate(`location.href.includes("compose=")`)),
      "clicking copy must not open a new message",
    );
  });
});
