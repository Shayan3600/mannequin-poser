// Project exact Object3D pivots through the studio camera without rendering pixels.
// Run against a clean baseline or a candidate tree using its own matching functions.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { Object3D, PerspectiveCamera } from "three";
import { createServer } from "vite";

const { values } = parseArgs({
  options: {
    root: { type: "string", default: "." },
    priority: { type: "string", default: "balanced" },
    catalog: { type: "string" },
    labels: { type: "string", default: ".catalog-cache/labels.json" },
    out: { type: "string", default: ".catalog-cache/qa/benchmark.json" },
    "swap-labels": { type: "boolean" },
    "legacy-labels": { type: "boolean" },
    "include-holdout": { type: "boolean" },
    "include-squat": { type: "boolean" },
    queries: { type: "string" },
    inspect: { type: "boolean" },
    subset: { type: "string" },
  },
});
if (!["balanced", "gesture", "view"].includes(values.priority))
  throw Error("Expected balanced, gesture or view");
const root = path.resolve(values.root);
async function catalogData() {
  if (values.catalog) return JSON.parse(await readFile(values.catalog, "utf8"));
  const manifest = await readFile(
    path.join(root, "src/features/inspiration/photoManifest.json"),
    "utf8",
  )
    .then(JSON.parse)
    .catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
  const folder = path.join(root, "public/reference-catalog");
  if (!manifest)
    return JSON.parse(await readFile(path.join(folder, "open-images-v1.json"), "utf8"));
  const images = [];
  for (const chunk of manifest.chunks) {
    if (!/^photos-[0-9a-f]{12}\.json$/.test(chunk.file)) throw Error("Invalid benchmark chunk");
    const payload = JSON.parse(await readFile(path.join(folder, chunk.file), "utf8"));
    if (payload.images.length !== chunk.count) throw Error("Invalid chunk count");
    images.push(...payload.images);
  }
  if (images.length !== manifest.total) throw Error("Incomplete benchmark bank");
  return { schema: 2, descriptor: "pose-2d-v2", images };
}
const server = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = (file) => server.ssrLoadModule(`/src/features/${file}.ts`);
  const { getPosePreset } = await load("studio/model/posePresets");
  const { floorY, ankleHeight, legLength, hipDepth, leg, restOnFloor } =
    await load("studio/model/stance");
  const { arm, spineBase, shoulderHeight, shoulderWidth, rotationEuler } = await load(
    "studio/model/rigGeometry",
  );
  const { projectCanonicalPose } = await load("studio/scene/poseProjection");
  const matching = await load("pose-matching/index");
  const { createPoseDescriptor, mirrorPoseDescriptor } = matching;
  const { parsePoseCatalog, rankCatalogReferences } = await load("inspiration/poseCatalog");
  const angles = {
    front: [0, 1.8, 7],
    oblique: [4, 2.8, 5.5],
    side: [7, 1.8, 0],
    back: [0, 1.8, -7],
  };
  const frames = {
    neutral: {},
    ...(values["include-squat"] ? { squat: {} } : {}),
    contrapposto: {},
    // Freeze the original seated query even when the new preset evolves.
    seated: {
      torso: [0, 0, 4],
      neck: [0, 0, -4],
      leftShoulder: [-12, 100, -10],
      rightShoulder: [-12, -100, 10],
      leftElbow: [0, 0, -62],
      rightElbow: [0, 0, 62],
      leftHip: [-78, 0, -7],
      rightHip: [-78, 0, 7],
      leftKnee: [96, 0, 0],
      rightKnee: [96, 0, 0],
    },
    reaching: {},
    high: {
      leftShoulder: [0, 0, -152],
      rightShoulder: [0, 0, 152],
      leftHip: [0, 0, -18],
      rightHip: [0, 0, 18],
    },
    spread: { leftShoulder: [0, 0, -90], rightShoulder: [0, 0, 90] },
    stride: {
      leftShoulder: [-32, 75, -10],
      rightShoulder: [27, -65, 14],
      leftHip: [19, 0, -3],
      leftKnee: [22, 0, 0],
      rightHip: [-28, 0, 5],
      rightKnee: [12, 0, 0],
    },
    run: {
      torso: [21, 0, 0],
      leftShoulder: [-43, 90, -8],
      rightShoulder: [42, -90, 11],
      leftElbow: [0, 0, -65],
      rightElbow: [0, 0, 86],
      leftHip: [20, 0, -6],
      leftKnee: [90, 0, 0],
      rightHip: [-55, 0, 5],
      rightKnee: [51, 0, 0],
    },
  };
  const holdout = {
    balance: {
      leftHip: [-84, -12, -12],
      leftKnee: [84, 0, 0],
      rightShoulder: [0, 0, 82],
      leftShoulder: [0, 0, -66],
    },
    wave: {
      leftShoulder: [0, 0, -85],
      leftElbow: [0, 0, -95],
      rightShoulder: [-12, 0, 11],
      rightHip: [0, 0, 13],
    },
    low: {
      leftHip: [-74, 0, -20],
      rightHip: [-74, 0, 20],
      leftKnee: [118, 0, 0],
      rightKnee: [118, 0, 0],
      torso: [35, 0, 0],
      leftShoulder: [-62, 0, -8],
      rightShoulder: [-62, 0, 8],
    },
    sprint: {
      torso: [30, 0, -6],
      leftShoulder: [36, 100, -12],
      rightShoulder: [-34, -85, 9],
      leftElbow: [0, 0, -82],
      rightElbow: [0, 0, 74],
      leftHip: [-66, 0, -5],
      leftKnee: [64, 0, 0],
      rightHip: [25, 0, 6],
      rightKnee: [71, 0, 0],
    },
    offset: {
      torso: [0, 0, 7],
      leftHip: [-88, 0, -9],
      rightHip: [-71, 12, 14],
      leftKnee: [97, 0, 0],
      rightKnee: [68, 0, 0],
      leftShoulder: [0, 89, -15],
      rightShoulder: [-9, -102, 11],
      leftElbow: [0, 0, -83],
      rightElbow: [0, 0, 92],
    },
  };
  function add(parent, x, y, z, rotation, order) {
    const node = new Object3D();
    node.position.set(x, y, z);
    if (rotation) node.rotation.copy(rotationEuler(rotation, order));
    parent.add(node);
    return node;
  }
  function project(name, changes, position) {
    const base = getPosePreset(
      ["neutral", "contrapposto", "seated", "reaching", "squat"].includes(name) ? name : "neutral",
    ).frame;
    const frame = restOnFloor({ ...base, joints: { ...base.joints, ...changes } });
    const j = frame.joints;
    const hips = add(
      new Object3D(),
      0,
      floorY + ankleHeight + legLength + frame.rootHeight,
      hipDepth(frame),
    );
    const trunk = add(hips, 0, spineBase, 0, j.torso);
    const neck = add(trunk, 0, 0.966, 0, j.neck);
    const nodes = { head: add(neck, 0, 0.236, 0.028) };
    for (const side of ["left", "right"]) {
      const sign = side === "left" ? -1 : 1;
      const shoulder = add(
        trunk,
        sign * shoulderWidth,
        shoulderHeight,
        0,
        j[`${side}Shoulder`],
        arm.order,
      );
      const elbow = add(shoulder, 0, -arm.upper, 0, j[`${side}Elbow`]);
      const hip = add(hips, sign * 0.169, 0, 0, j[`${side}Hip`], leg.order);
      const knee = add(hip, 0, -leg.upper, 0, j[`${side}Knee`]);
      Object.assign(nodes, {
        [`${side}Shoulder`]: shoulder,
        [`${side}Elbow`]: elbow,
        [`${side}Wrist`]: add(elbow, 0, -arm.lower, 0),
        [`${side}Hip`]: hip,
        [`${side}Knee`]: knee,
        [`${side}Ankle`]: add(knee, 0, -leg.lower, 0),
      });
    }
    const cam = new PerspectiveCamera(38, 792 / 765, 0.1, 1000);
    cam.position.set(...position);
    cam.lookAt(0, 0.85, 0);
    const projected = projectCanonicalPose(nodes, cam, cam.aspect);
    const snapshot = { frame, camera: { position, target: [0, 0.85, 0], view: "free" } };
    if (!values["legacy-labels"] && !values["swap-labels"] && matching.createMannequinDescriptor)
      return { ...snapshot, query: matching.createMannequinDescriptor(projected) };
    if (values["swap-labels"]) {
      for (const part of ["Shoulder", "Elbow", "Wrist", "Hip", "Knee", "Ankle"]) {
        const joints = projected.joints;
        const left = `left${part}`,
          right = `right${part}`;
        [joints[left], joints[right]] = [joints[right], joints[left]];
      }
      if (projected.articulation)
        projected.articulation = projected.articulation.map((_, i, a) => a[i ^ 1]);
    }
    return { ...snapshot, query: createPoseDescriptor(projected) };
  }

  const frozen = values.queries ? JSON.parse(await readFile(values.queries, "utf8")) : null;
  const labels = await readFile(values.labels, "utf8")
    .then(JSON.parse)
    .catch((error) => {
      if (error.code === "ENOENT") return {};
      throw error;
    });
  const start = performance.now();
  const data = await catalogData();
  const all = parsePoseCatalog(data);
  if (all.length !== data.images.length) throw Error("The parser skipped benchmark rows");
  const entries =
    values.subset === "actions" ? all.filter((item) => labels[item.reference.id.slice(12)]) : all;
  if (!entries.length) throw Error("Empty benchmark catalog");
  const parseMs = performance.now() - start;
  const timings = [];
  const rows = {};
  const goals = {
    neutral: "Stand",
    contrapposto: "Stand",
    seated: "Sit",
    stride: "Walk",
    run: "Run",
    sprint: "Run",
    offset: "Sit",
  };
  for (const [name, changes] of Object.entries(
    values["include-holdout"] ? { ...frames, ...holdout } : frames,
  )) {
    const views =
      name in holdout
        ? { left: [-4.8, 2, 5.5], high: [2, 4, 6.3], reverse: [-6.9, 1.55, 1.45] }
        : angles;
    for (const [view, position] of Object.entries(views)) {
      const { query, frame, camera } =
        frozen?.rows[`${name}-${view}`] ?? project(name, changes, position);
      const before = performance.now();
      const ranked = rankCatalogReferences(entries, query, 50, values.priority);
      timings.push(performance.now() - before);
      const hits = ranked.slice(0, 10).map((result) => {
        const { entry, score, match } = result;
        const id = entry.reference.id.slice(12);
        // The baseline returned the best score without its person index.
        // Recover the same winner, including the original tie rule, before
        // measuring body orientation or knee flexion in group photographs.
        const winner =
          result.personIndex ??
          entry.descriptors.reduce(
            (best, subject, index) => {
              try {
                const item = matching.scorePoseSimilarity(query, subject);
                const rank = matching.rankPoseMatch(item);
                return rank > best.rank ? { rank, index } : best;
              } catch {
                return best;
              }
            },
            { rank: -1, index: 0 },
          ).index;
        const desc = entry.descriptors[winner];
        const pose = match.mirrored ? mirrorPoseDescriptor(desc) : desc;
        const x = (i) => pose.coordinates[2 * i],
          y = (i) => pose.coordinates[2 * i + 1];
        const raised = [5, 6].filter(
          (w) => pose.visibility[w] >= 0.5 && y(w) < (y(1) + y(2)) / 2 - 0.15,
        ).length;
        const legs = pose.articulation?.slice(2);
        const bent =
          legs?.every((a) => a !== null) &&
          Math.max(legs[0], legs[1]) < 0.7 &&
          Math.min(legs[2], legs[3]) > 0.28;
        return {
          id,
          score: +score.toFixed(4),
          flip: match.mirrored,
          person: winner,
          action: labels[id],
          ...(values.inspect
            ? {
                descriptor: pose,
                confidence: match.confidence,
                common: match.comparedJoints,
                seatedContext: entry.seatedContext,
              }
            : {}),
          front: x(1) > x(2) && x(7) > x(8),
          back: x(1) < x(2) && x(7) < x(8),
          side: Math.abs(x(1) - x(2)) < 0.34 && Math.abs(x(7) - x(8)) < 0.24,
          raised,
          bent: Boolean(bent),
          multiple: entry.descriptors.length > 1,
        };
      });
      rows[`${name}-${view}`] = { name, view, query, frame, camera, goal: goals[name], hits };
    }
  }
  const warm = timings.slice(1).sort((a, b) => a - b);
  const timing = {
    parseMs,
    cold: timings[0],
    warmP50: warm[Math.floor(warm.length * 0.5)],
    warmP95: warm[Math.floor(warm.length * 0.95)],
  };
  const metrics = {};
  function counted(key, subset, predicate) {
    const hits = subset.flatMap((row) => row.hits);
    metrics[key] = [hits.filter(predicate).length, hits.length];
  }
  const results = Object.values(rows);
  const presets = results.filter((row) =>
    ["neutral", "contrapposto", "seated", "reaching"].includes(row.name),
  );
  counted(
    "frontOrOblique",
    presets.filter((r) => ["front", "oblique"].includes(r.view)),
    (h) => h.front,
  );
  counted(
    "back",
    presets.filter((r) => r.view === "back"),
    (h) => h.back,
  );
  counted(
    "side",
    presets.filter((r) => r.view === "side"),
    (h) => h.side,
  );
  counted(
    "oneRaised",
    presets.filter((r) => r.name === "reaching"),
    (h) => h.raised === 1,
  );
  counted(
    "twoRaised",
    results.filter((r) => r.name === "high"),
    (h) => h.raised === 2,
  );
  counted(
    "bent",
    presets.filter((r) => r.name === "seated"),
    (h) => h.bent,
  );
  for (const [pose, goal] of Object.entries(goals)) {
    const cases = results
      .filter((r) => r.name === pose)
      .map((row) => ({ ...row, hits: row.hits.filter((h) => h.action) }));
    if (cases.length) counted(`${pose}Label`, cases, (h) => h.action === goal);
  }
  const summary = { images: entries.length, queries: results.length, timing, metrics };
  await mkdir(path.dirname(values.out), { recursive: true });
  await writeFile(values.out, `${JSON.stringify({ ...summary, rows }, null, 2)}\n`);
  console.log(JSON.stringify(summary));
} finally {
  await server.close();
}
