import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MEDIAPIPE_VERSION = "1.0.1";
const MODEL_FILE_NAME = "pose_landmarker_full.task";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
const MODEL_SIZE_BYTES = 9_398_198;
const MODEL_SHA256 = "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1";

const WASM_ASSETS = new Map([
  ["vision_wasm_internal.js", 323_377],
  ["vision_wasm_internal.wasm", 11_756_954],
  ["vision_wasm_module_internal.js", 323_415],
  ["vision_wasm_module_internal.wasm", 11_756_972],
  ["vision_wasm_nosimd_internal.js", 323_180],
  ["vision_wasm_nosimd_internal.wasm", 10_960_242],
]);

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, "..");
const require = createRequire(import.meta.url);
const packageWasmEntry = require.resolve("@mediapipe/tasks-vision/vision_wasm_internal.js");
const packageWasmDirectory = path.dirname(packageWasmEntry);
const packageRoot = path.dirname(packageWasmDirectory);
const packageManifestPath = path.join(packageRoot, "package.json");
const sourceModelPath = path.join(
  repositoryRoot,
  "third_party",
  "mediapipe",
  "models",
  MODEL_FILE_NAME,
);
const outputRoot = path.join(repositoryRoot, "public", "vendor", "mediapipe");
const outputWasmDirectory = path.join(outputRoot, "wasm");
const outputModelDirectory = path.join(outputRoot, "models");

async function assertFileSize(filePath, expectedSize, label) {
  let fileStats;
  try {
    fileStats = await stat(filePath);
  } catch (error) {
    throw new Error(`${label} is missing at ${filePath}`, { cause: error });
  }

  if (!fileStats.isFile()) {
    throw new Error(`${label} is not a regular file: ${filePath}`);
  }
  if (fileStats.size !== expectedSize) {
    throw new Error(`${label} has ${fileStats.size} bytes; expected ${expectedSize}: ${filePath}`);
  }
}

async function sha256(filePath) {
  const contents = await readFile(filePath);
  return sha256Bytes(contents);
}

function sha256Bytes(contents) {
  return createHash("sha256").update(contents).digest("hex");
}

async function ensureModelSource() {
  try {
    await verifyModel(sourceModelPath, "Cached Pose Landmarker model");
    return "cache";
  } catch (error) {
    if (!isMissingFileError(error) && !isMissingFileError(error?.cause)) throw error;
  }

  await mkdir(path.dirname(sourceModelPath), { recursive: true });
  const response = await fetch(MODEL_URL, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) {
    throw new Error(`Pose Landmarker download failed with HTTP ${response.status}.`);
  }
  const modelBytes = new Uint8Array(await response.arrayBuffer());
  if (modelBytes.byteLength !== MODEL_SIZE_BYTES) {
    throw new Error(
      `Downloaded Pose Landmarker has ${modelBytes.byteLength} bytes; expected ${MODEL_SIZE_BYTES}.`,
    );
  }
  const actualSha256 = sha256Bytes(modelBytes);
  if (actualSha256 !== MODEL_SHA256) {
    throw new Error(
      `Downloaded Pose Landmarker SHA-256 is ${actualSha256}; expected ${MODEL_SHA256}.`,
    );
  }
  await writeFile(sourceModelPath, modelBytes, { flag: "wx" });
  return "download";
}

function isMissingFileError(error) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

async function verifyModel(filePath, label) {
  await assertFileSize(filePath, MODEL_SIZE_BYTES, label);
  const actualSha256 = await sha256(filePath);
  if (actualSha256 !== MODEL_SHA256) {
    throw new Error(`${label} SHA-256 is ${actualSha256}; expected ${MODEL_SHA256}: ${filePath}`);
  }
}

async function verifyPackageVersion() {
  const packageManifest = JSON.parse(await readFile(packageManifestPath, "utf8"));
  if (packageManifest.version !== MEDIAPIPE_VERSION) {
    throw new Error(
      `Installed @mediapipe/tasks-vision version is ${String(packageManifest.version)}; expected ${MEDIAPIPE_VERSION}. Run npm ci.`,
    );
  }
}

async function prepareWasmAssets() {
  await mkdir(outputWasmDirectory, { recursive: true });

  for (const [fileName, expectedSize] of WASM_ASSETS) {
    const sourcePath = path.join(packageWasmDirectory, fileName);
    const destinationPath = path.join(outputWasmDirectory, fileName);
    await assertFileSize(sourcePath, expectedSize, `MediaPipe WASM source ${fileName}`);
    await copyFile(sourcePath, destinationPath);
    await assertFileSize(
      destinationPath,
      expectedSize,
      `Prepared MediaPipe WASM asset ${fileName}`,
    );
  }
}

async function prepareModelAsset() {
  const source = await ensureModelSource();
  await verifyModel(sourceModelPath, "Pinned Pose Landmarker model");
  await mkdir(outputModelDirectory, { recursive: true });

  const destinationPath = path.join(outputModelDirectory, MODEL_FILE_NAME);
  await copyFile(sourceModelPath, destinationPath);
  await verifyModel(destinationPath, "Prepared Pose Landmarker model");
  return source;
}

await verifyPackageVersion();
await prepareWasmAssets();
const modelSource = await prepareModelAsset();

console.log(
  `Prepared MediaPipe ${MEDIAPIPE_VERSION}: ${WASM_ASSETS.size} WASM assets and verified ${MODEL_FILE_NAME} from ${modelSource}.`,
);
