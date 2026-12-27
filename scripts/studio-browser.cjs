// Run after npm run build. Playwright must be available to Node.
// Browser traffic stays on loopback. Stand-in photos exercise UI only.
// Use scripts/review-pose-results.cjs for real retrieval quality.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { once } = require("node:events");
const { createServer } = require("node:http");
const path = require("node:path");

async function main() {
  const manifest = JSON.parse(
    await readFile("src/features/inspiration/photoManifest.json", "utf8"),
  );
  const root = path.resolve("dist");
  const server = createServer(async (req, res) => {
    try {
      const route = new URL(req.url, "http://localhost").pathname;
      if (req.method !== "GET") return res.writeHead(405).end();
      if (route.startsWith("/api/"))
        return res.writeHead(200, { "Content-Type": "application/json" }).end(
          JSON.stringify({
            providers: { wikimedia: { status: "available" }, pexels: { status: "unconfigured" } },
          }),
        );
      const file = path.resolve(root, `.${route === "/" ? "/index.html" : route}`);
      if (!file.startsWith(root + path.sep)) return res.writeHead(404).end();
      const mime = {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".woff2": "font/woff2",
        ".wasm": "application/wasm",
        ".png": "image/png",
      };
      const data = await readFile(file);
      res
        .writeHead(200, { "Content-Type": mime[path.extname(file)] ?? "application/octet-stream" })
        .end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  let browser;
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({
      headless: true,
      channel: process.argv[2] || "msedge",
      args: ["--enable-unsafe-swiftshader"],
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const errors = [],
      network = [],
      chunks = [];
    let local = false;
    let preview, offlineFile;
    const totalText = manifest.total.toLocaleString("en-US");
    page.on("pageerror", (e) => errors.push(String(e)));
    await context.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === origin) {
        if (req.method() !== "GET") {
          errors.push(`Unexpected ${req.method()}`);
          return route.abort();
        }
        if (url.pathname.includes("/photos-")) {
          const file = path.basename(url.pathname);
          chunks.push(file);
          if (file === offlineFile) return route.abort();
        }
        return route.continue();
      }
      if (local) network.push(url.hostname);
      if (!local && preview && req.resourceType() === "image")
        return route.fulfill({ contentType: "image/png", body: preview });
      return route.abort();
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const saved = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem("mannequin-poser.project.v1")));
    const settle = () =>
      page.waitForFunction(
        () => document.querySelector(".match-figure svg") && document.querySelector(".limb-handle"),
      );
    page.setDefaultTimeout(18000);
    await page.goto(origin);
    await settle();
    const handSpan = () =>
      page.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const points = Array.from(
          document.querySelectorAll(".limb-handle"),
          (n) => n.getBoundingClientRect().top,
        );
        return Math.max(...points) - Math.min(...points);
      });
    const initialSpan = await handSpan();
    await button("3/4").click();
    assert.ok(
      initialSpan > 0 && Math.abs(initialSpan - (await handSpan())) < 1,
      "Opening camera must already fit",
    );
    const angle = page.getByRole("spinbutton", { name: "Swing for Right shoulder in degrees" });
    await angle.fill("-37");
    await angle.press("Enter");
    await button("Mirror pose").click();
    await button("Undo").click();
    assert.equal(await angle.inputValue(), "-37");
    await button("Undo").click();
    assert.equal(await angle.inputValue(), "0");
    await button("Redo").click();
    assert.equal(await angle.inputValue(), "-37");
    await button("Lock left foot").click();
    await button("Left knee").click();
    assert.ok(await page.getByRole("spinbutton", { name: /Bend for Left knee/ }).isDisabled());
    await button("Save").click();
    assert.equal((await saved()).pose.frame.footLocks.left, true);
    await page.reload();
    await settle();
    assert.equal(await angle.inputValue(), "-37");
    await page.locator(".pose-card").filter({ hasText: "Reaching" }).click();
    await button("Front").click();
    await page.waitForTimeout(400);
    const hand = page.locator(".limb-handle").first();
    const box = await hand.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 68, y - 39, { steps: 8 });
    await page.mouse.up();
    await page.getByText("Pose / Custom", { exact: true }).waitFor();
    await button("Undo").click();
    await page.getByText("Pose / Reaching", { exact: true }).waitFor();
    await page.waitForTimeout(280);
    preview = Buffer.from(
      await page
        .locator("canvas")
        .first()
        .evaluate((el) => el.toDataURL().split(",")[1]),
      "base64",
    );
    assert.ok(preview.length > 20000);
    assert.equal(chunks.length, 0);
    console.log("Passed precise edits, mirror history, locks, save, reload, drag and undo");
    const start = Date.now();
    await button("Find matches").click();
    await page.locator(".match-meter").first().waitFor({ state: "attached" });
    const first = Date.now() - start;
    await page.waitForFunction(
      (total) =>
        document.querySelector(".status-count")?.innerText.includes(total) &&
        !document.querySelector(".loading-more"),
      manifest.total.toLocaleString("en-US"),
    );
    const full = Date.now() - start;
    assert.deepEqual(
      chunks,
      manifest.chunks.map((c) => c.file),
    );
    assert.equal(await page.locator(".inspiration-card").count(), 18);
    // A quick worker can finish between polls of the transient loading text.
    // This fixture changes the top photo when the camera turns to the side.
    const previous = await page
      .locator(".inspiration-card .source-link")
      .first()
      .getAttribute("href");
    assert.ok(previous);
    const camera = Date.now();
    await button("Side").click();
    await page.waitForFunction(
      ({ total, previous }) => {
        const current = document
          .querySelector(".inspiration-card .source-link")
          ?.getAttribute("href");
        return (
          current &&
          current !== previous &&
          document.querySelector(".status-count")?.innerText.includes(total)
        );
      },
      { total: manifest.total.toLocaleString("en-US"), previous },
    );
    console.log({ first, full, rerankWithCamera: Date.now() - camera });
    await button("Larger images").click();
    assert.equal(await page.locator(".inspiration-grid").getAttribute("data-large"), "true");
    await button("Show more matches").click();
    assert.equal(await page.locator(".inspiration-card").count(), 36);
    const firstPhoto = page.locator(".inspect-picture").first();
    await firstPhoto.click();
    await button("Frame person").click();
    await button("Joint guide").click();
    await page.keyboard.press("ArrowRight");
    await page.getByText("2 / 36", { exact: true }).waitFor();
    await button("Image only").click();
    assert.equal(await button("Image only").getAttribute("aria-pressed"), "true");
    await button("Image only").click();
    assert.equal(await button("Frame person").getAttribute("aria-pressed"), "true");
    const flipped = await button("Flip").getAttribute("aria-pressed");
    await button("Flip").click();
    assert.notEqual(await button("Flip").getAttribute("aria-pressed"), flipped);
    await page.locator("dialog .pin-button").click();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.activeElement?.classList.contains("inspect-picture"));
    await button("Save").click();
    const project = await saved();
    assert.equal(project.pinnedReferences.length, 1);
    assert.equal(project.camera.view, "side");
    assert.ok(!JSON.stringify(project).includes("imageFrame"));
    await page.reload();
    await settle();
    await button("1 pinned").click();
    assert.equal(await page.locator(".inspiration-card").count(), 1);
    await button("All references").click();
    await page.locator(".source-choice select").selectOption("met-index");
    await button("Match pose with The Met").click();
    await page.locator(".match-meter").first().waitFor({ state: "attached" });
    console.log(
      "Passed full photo index, camera, expand, comparison, keyboard, persistent pin and Met",
    );
    local = true;
    await page.reload();
    await settle();
    await page
      .locator("input[type=file]")
      .setInputFiles({ name: "art-studio-test.png", mimeType: "image/png", buffer: preview });
    await button("Analyze local pose").click();
    const summary = page.locator(".source-actions [aria-live]");
    await page.waitForFunction(
      () => {
        const text = document.querySelector(".source-actions [aria-live]")?.textContent;
        return text && !/ready to analyze|Analyzing|Preparing/i.test(text);
      },
      {},
      { timeout: 60000 },
    );
    console.log(
      "Local inference on synthetic studio export:",
      await summary.innerText(),
      "blocked external requests",
      network.length,
    );
    assert.match(await summary.innerText(), /1 image analyzed on this device/);
    await page.locator(".pin-button").first().click();
    assert.equal(await page.locator(".save-status").textContent(), "Restored local draft");
    await button("2 pinned").click();
    await page.getByText(/Private pins clear/).waitFor();
    await button("All references").click();
    await button("Save").click();
    assert.equal((await saved()).pinnedReferences.length, 1);
    assert.ok(!/art-studio-test|blob:|data:image/.test(JSON.stringify(await saved())));
    await page.locator(".remove-private").click();
    assert.equal(await page.locator(".remove-private").count(), 0);
    await page.reload();
    await settle();
    await button("1 pinned").waitFor();
    assert.equal(await page.locator(".remove-private").count(), 0);
    console.log("Passed private image import, storage isolation and removal", browser.version());
    // A simulated last-chunk loss must not drop all earlier verified files.
    local = false;
    offlineFile = manifest.chunks.at(-1).file;
    const partialText = (manifest.total - manifest.chunks.at(-1).count).toLocaleString("en-US");
    const waitCount = (total) =>
      page.waitForFunction(
        (value) =>
          document.querySelector(".status-count")?.textContent.includes(value) &&
          !document.querySelector(".loading-more"),
        total,
      );
    await page.setViewportSize({ width: 390, height: 844 });
    await button("References").click();
    await button("Find matches").click();
    await page.getByText(/Only part of the library/).waitFor();
    await waitCount(partialText);
    offlineFile = undefined;
    await button("Retry").click();
    await waitCount(totalText);
    for (const width of [390, 320]) {
      const height = width === 320 ? 568 : 844;
      await page.setViewportSize({ width, height });
      // Resizing changes the projected query. Wait for a scored grid at
      // the new size before measuring. A fixed delay can catch a rerank.
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      await waitCount(totalText);
      const grid = page.locator(".inspiration-grid");
      await grid.locator(".match-meter").first().waitFor({ state: "attached" });
      const firstPin = await grid.locator(".pin-button").first().boundingBox();
      const panel = await page.locator(".inspiration-panel").boundingBox();
      assert.ok(
        panel &&
          firstPin &&
          firstPin.y >= Math.max(0, panel.y) &&
          firstPin.y + firstPin.height <= Math.min(height, panel.y + panel.height) &&
          firstPin.x >= 0 &&
          firstPin.x + firstPin.width <= width,
        `First pin outside results at ${width}×${height}: ${JSON.stringify({ panel, firstPin })}`,
      );
      await page.locator(".inspect-picture").first().click();
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "32px";
      });
      await button("Joint guide").click();
      const dialog = page.locator("dialog");
      assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      const close = await button("Close comparison").boundingBox();
      assert.ok(close && close.x + close.width <= width);
      await button("Close comparison").click();
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "";
      });
    }
    console.log("Passed late failure, retry, phone first pins, doubled text and dialog escape");
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
