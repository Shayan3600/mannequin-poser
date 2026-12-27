// Run after a production build and pose-benchmark.mjs, with Playwright available.
// The review sheets are local-only. They contain third-party photos. Keep them
// in the ignored cache and consult the source records before any further use.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { once } = require("node:events");
const { parseArgs } = require("node:util");
const { values } = parseArgs({
  options: {
    cases: { type: "string" },
    runs: { type: "string" },
    catalog: { type: "string" },
    out: { type: "string", default: "review" },
    limit: { type: "string", default: "5" },
    seed: { type: "string", default: "1801" },
    channel: { type: "string", default: "msedge" },
  },
});
const limit = +values.limit;
if (
  !values.cases ||
  !values.runs ||
  !Number.isInteger(limit) ||
  limit < 1 ||
  limit > 10 ||
  !/^[-a-zA-Z0-9_]+$/.test(values.out)
)
  throw Error("Use --cases and --runs with comma-separated names");
let seed = +values.seed;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const cache = path.resolve(".catalog-cache/qa"),
  out = path.join(cache, values.out);
const dist = path.resolve("dist");
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const cases = values.cases.split(",");
const runs = Object.fromEntries(
  values.runs.split(",").map((name) => {
    if (!/^[-a-zA-Z0-9_]+$/.test(name)) throw Error("Invalid benchmark name");
    return [name, read(path.join(cache, `${name}.json`)).rows];
  }),
);
const match = (name, which) => runs[name][which];
const catalog = values.catalog
  ? read(values.catalog).images
  : read("src/features/inspiration/photoManifest.json").chunks.flatMap((chunk) => {
      if (!/^photos-[0-9a-f]{12}\.json$/.test(chunk.file)) throw Error("Invalid catalog name");
      return read(path.join("public/reference-catalog", chunk.file)).images;
    });
const splits = new Map(catalog.map((item) => [item.id, item.split]));
function photo(id) {
  // The historical bank has only test photos.
  const split = splits.get(id) ?? "test";
  if (!/^[a-f0-9]{16}$/.test(id) || !["train", "test", "validation"].includes(split))
    throw Error("Invalid image key");
  return `https://open-images-dataset.s3.amazonaws.com/${split}/${id}.jpg`;
}
const result = { seed: +values.seed, limit, cases: {} };
for (const id of cases) {
  const variants = Object.fromEntries(
    Object.keys(runs).map((k) => [
      k,
      match(k, id)
        .hits.slice(0, limit)
        .map((h) => h.id),
    ]),
  );
  const pool = [...new Set(Object.values(variants).flat())];
  for (let j = pool.length - 1; j > 0; j--) {
    const i = Math.floor(random() * (j + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  result.cases[id] = {
    pool,
    orders: Object.fromEntries(
      Object.entries(variants).map(([k, list]) => [k, list.map((key) => pool.indexOf(key) + 1)]),
    ),
  };
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method !== "GET") {
    res.writeHead(405).end();
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    res
      .writeHead(200, { "Content-Type": "application/json" })
      .end('{"providers":{"wikimedia":{"status":"available"},"pexels":{"status":"unconfigured"}}}');
    return;
  }
  const file = path.resolve(dist, `.${url.pathname === "/" ? "/index.html" : url.pathname}`);
  if (
    !file.startsWith(dist + path.sep) ||
    !fs.statSync(file, { throwIfNoEntry: false })?.isFile()
  ) {
    res.writeHead(404).end();
    return;
  }
  const mime = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
  };
  res.writeHead(200, { "Content-Type": mime[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});

async function poseImage(app, origin, snapshot) {
  const draft = {
    schemaVersion: 1,
    pose: {
      schemaVersion: 1,
      title: "Pose study",
      currentPresetId: null,
      mannequinVersion: "procedural-v2",
      frame: snapshot.frame,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    pinnedReferences: [],
    camera: snapshot.camera,
  };
  await app.evaluate(
    (draft) => localStorage.setItem("mannequin-poser.project.v1", JSON.stringify(draft)),
    draft,
  );
  await app.goto(origin, { waitUntil: "domcontentloaded" });
  await app.addStyleTag({ content: ".stage{width:792px!important;height:765px!important}" });
  await app.waitForFunction(
    () =>
      document.querySelector(".match-figure svg") &&
      document.querySelector("canvas")?.width === 792,
  );
  await app.getByText("Restored local draft", { exact: true }).waitFor();
  await app.evaluate(
    () =>
      new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))),
      ),
  );
  return app
    .locator("canvas")
    .first()
    .evaluate((c) => c.toDataURL());
}

async function main() {
  let browser;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(cache, `${values.out}-key.json`), JSON.stringify(result, null, 2));
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({
      channel: values.channel,
      headless: true,
      args: ["--enable-unsafe-swiftshader"],
    });
    const app = await browser.newPage({
      viewport: { width: 1540, height: 900 },
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
    });
    const sheet = await browser.newPage({ deviceScaleFactor: 1 });
    await app.goto(origin);
    app.setDefaultTimeout(12000);
    for (const [key, { pool }] of Object.entries(result.cases)) {
      const sample = Object.values(runs)[0][key];
      for (const run of Object.values(runs)) {
        if (
          JSON.stringify([run[key].frame, run[key].camera]) !==
          JSON.stringify([sample.frame, sample.camera])
        )
          throw Error("Unpaired poses");
      }
      const target = await poseImage(app, origin, sample);
      const batches = Math.ceil(pool.length / 15);
      for (let i = 0; i < batches; i++) {
        const pageIds = pool.slice(i * 15, i * 15 + 15);
        await sheet.setViewportSize({
          width: 1280,
          height: Math.ceil((pageIds.length + 1) / 4) * 320,
        });
        await sheet.setContent(
          '<style>body{margin:0;display:grid;grid-template-columns:repeat(4,1fr);font:550 19px system-ui;background:#e7eaf0}div{background:#273242;color:white;text-align:center;border:1px solid #fff;box-sizing:border-box;height:320px}img{background:#f4f5f7;display:block;width:100%;height:290px;object-fit:contain}</style><div>Target<img src="' +
            target +
            '"></div>' +
            pageIds
              .map(
                (id, j) =>
                  "<div>" +
                  (i * 15 + j + 1) +
                  '<img referrerpolicy="no-referrer" src="' +
                  photo(id) +
                  '"></div>',
              )
              .join(""),
          { waitUntil: "load", timeout: 60000 },
        );
        const missing = await sheet.evaluate(() =>
          [...document.images]
            .filter((i) => !i.naturalWidth)
            .map((i) => i.parentElement.textContent),
        );
        const title = key + (batches > 1 ? `-${i + 1}` : "");
        console.log(title, pageIds.length, "missing", missing);
        await sheet.screenshot({ path: path.join(out, `${title}.jpg`), type: "jpeg", quality: 91 });
        if (missing.length) process.exitCode = 1;
      }
    }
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
