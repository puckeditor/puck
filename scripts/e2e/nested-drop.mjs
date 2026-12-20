/**
 * Regression check for puckeditor/puck#1955.
 *
 * Fast drawer drops into a deeply nested slot used to commit to an outer
 * zone because the deepest-zone enablement is debounced while moving and the
 * release could happen before it fired. This script reproduces the issue with
 * the deterministic fixture in `apps/demo/app/nested-drop-regression` and
 * asserts that an immediate release lands in the deepest panel slot at the
 * gap nearest the pointer.
 *
 * Run the demo first, e.g.:
 *   pnpm --filter demo dev --port 3000
 * then:
 *   node scripts/e2e/nested-drop.mjs
 *
 * Environment:
 *   NESTED_DROP_URL  override the page URL
 *   NESTED_DROP_RUNS number of rapid drops (default 6)
 */
import puppeteer from "puppeteer";
import { getBox } from "./utils/get-box.mjs";

const URL =
  process.env.NESTED_DROP_URL || "http://localhost:3000/nested-drop-regression";
const RUNS = Number(process.env.NESTED_DROP_RUNS || 6);

const DEEP_ZONE = "Panel-regression-2:items";
const EXISTING_TEXT_ID = "Text-p2";
const KNOWN_PANEL_IDS = new Set(["Panel-regression-1", "Panel-regression-2"]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForBox = async (page, selector, timeoutMs = 45000) => {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const box = await getBox(page, selector);

    if (box && box.width > 0 && box.height > 0) {
      return box;
    }

    await sleep(250);
  }

  return null;
};

/**
 * Returns where the newly inserted Panel landed. The fixture's two panels are
 * the only known Panel ids; every other Panel is the dragged one.
 */
const inspectLanding = (data) => {
  if (!data) return null;

  for (const [zone, items] of Object.entries(data.zones || {})) {
    const deepItems = items || [];
    const newIndex = deepItems.findIndex(
      (item) => item?.type === "Panel" && !KNOWN_PANEL_IDS.has(item.props?.id)
    );

    if (newIndex > -1) {
      const existingTextIndex = deepItems.findIndex(
        (item) => item?.props?.id === EXISTING_TEXT_ID
      );

      return {
        zone,
        newIndex,
        // The pointer targets the middle of the slot, below the existing text,
        // so the new panel must be inserted after that text.
        afterExistingText:
          existingTextIndex === -1 || newIndex > existingTextIndex,
      };
    }
  }

  const rootIndex = (data.content || []).findIndex(
    (item) => item?.type === "Panel" && !KNOWN_PANEL_IDS.has(item.props?.id)
  );

  if (rootIndex > -1) {
    return {
      zone: "root:default-zone",
      newIndex: rootIndex,
      afterExistingText: false,
    };
  }

  return null;
};

const runOnce = async (browser, index) => {
  const page = await browser.newPage();
  await page.setViewport({ width: 2000, height: 1200 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error).slice(0, 200)));

  try {
    await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 90000 });

    const source = await waitForBox(page, '[data-testid="drawer-item:Panel"]');
    const target = await waitForBox(
      page,
      `[data-puck-dropzone="${DEEP_ZONE}"]`
    );

    if (!source || !target) {
      return { index, ok: false, reason: "missing source/target box", errors };
    }

    await page.evaluate(() =>
      document
        .querySelector('[data-testid="drawer-item:Panel"]')
        ?.scrollIntoView({ block: "center" })
    );
    await sleep(200);

    // Re-read after scrolling so coordinates are current.
    const sourceBox = await getBox(page, '[data-testid="drawer-item:Panel"]');
    const sx = sourceBox.x + sourceBox.width / 2;
    const sy = sourceBox.y + sourceBox.height / 2;
    const tx = target.x + target.width / 2;
    const ty = target.y + target.height / 2;

    // Stage just outside the deep slot's leading edge and let the outer zone
    // settle. The deep slot is only entered in a short final burst, so the
    // release happens inside the area-change debounce window (#1955).
    const preX = target.x - 24;
    const preY = ty;

    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await sleep(300);

    for (let i = 1; i <= 20; i += 1) {
      await page.mouse.move(
        sx + ((preX - sx) * i) / 20,
        sy + ((preY - sy) * i) / 20
      );
      await sleep(20);
    }
    await sleep(250);

    for (let i = 1; i <= 4; i += 1) {
      await page.mouse.move(
        preX + ((tx - preX) * i) / 4,
        preY + ((ty - preY) * i) / 4
      );
      await sleep(12);
    }

    // No pause before release: this is the timing window from #1955.
    await page.mouse.up();

    // Wait for the committed document to contain the new panel.
    await page.waitForFunction(
      () => {
        const data = window.__nestedDropData;
        if (!data) return false;
        const all = [
          ...(data.content || []),
          ...Object.values(data.zones || {}).flat(),
        ];
        return all.some(
          (item) =>
            item?.type === "Panel" &&
            !["Panel-regression-1", "Panel-regression-2"].includes(
              item.props?.id
            )
        );
      },
      { timeout: 15000, polling: 100 }
    );

    await sleep(300);
    const data = await page.evaluate(() => window.__nestedDropData);
    const landing = inspectLanding(data);

    const zoneOk = landing?.zone === DEEP_ZONE;
    const orderOk = landing?.afterExistingText === true;

    return {
      index,
      ok: zoneOk && orderOk && errors.length === 0,
      zone: landing?.zone || "?",
      newIndex: landing?.newIndex,
      orderOk,
      errors,
    };
  } catch (error) {
    return {
      index,
      ok: false,
      reason: String(error?.message || error).slice(0, 200),
      errors,
    };
  } finally {
    await page.close();
  }
};

const browser = await puppeteer.launch({
  headless: true,
  args: ["--no-sandbox"],
});

try {
  const results = [];
  for (let i = 0; i < RUNS; i += 1) {
    results.push(await runOnce(browser, i));
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(
    `nested-drop: ${passed}/${RUNS} rapid drops landed correctly in ${DEEP_ZONE}`
  );

  for (const result of results) {
    console.log(
      `  run ${result.index}: ${result.ok ? "PASS" : "FAIL"} ` +
        `zone=${result.zone || "?"} index=${result.newIndex ?? "?"} ` +
        `order=${result.orderOk ? "ok" : "bad"}` +
        `${result.reason ? ` (${result.reason})` : ""}` +
        `${result.errors.length ? ` errors=${result.errors.join("; ")}` : ""}`
    );
  }

  process.exitCode = passed === RUNS ? 0 : 1;
} finally {
  await browser.close();
}
