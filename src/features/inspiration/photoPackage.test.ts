import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import manifest from "./photoManifest.json";
import { parsePoseCatalog } from "./poseCatalog";

// Exercise the shipping parser on actual data in CI. The Python packager
// separately verifies provenance against the unbundled source metadata.
it("ships precisely the declared, digest-matched photo chunks without losing people", () => {
  const directory = "public/reference-catalog";
  const files = readdirSync(directory)
    .filter((name) => name.startsWith("photos-"))
    .sort();
  expect(files).toEqual(manifest.chunks.map((part) => part.file).sort());
  const ids = new Set<string>(),
    sources = new Set<string>();
  let photos = 0;
  for (const chunk of manifest.chunks) {
    expect(chunk.file).toMatch(/^photos-[0-9a-f]{12}\.json$/);
    const raw = readFileSync(`${directory}/${chunk.file}`);
    const digest = createHash("sha256").update(raw).digest("hex").slice(0, 12);
    expect(chunk.file).toBe(`photos-${digest}.json`);
    const data = JSON.parse(raw.toString("utf8"));
    expect(data.schema).toBe(2);
    const parsed = parsePoseCatalog(data);
    expect(parsed).toHaveLength(chunk.count);
    expect(
      parsed.every(
        ({ descriptors }, i) =>
          descriptors.length === data.images[i].poses.length &&
          descriptors.every((p) => p.imageFrame),
      ),
    ).toBe(true);
    for (const { reference } of parsed) {
      ids.add(reference.id);
      if (reference.landingUrl) sources.add(reference.landingUrl);
    }
    photos += parsed.length;
  }
  expect(ids.size).toBe(manifest.total);
  expect(sources.size).toBe(manifest.total);
  expect(photos).toBe(manifest.total);
}, 15000);
