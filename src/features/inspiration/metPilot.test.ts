/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { excludedMetSculptures } from "../../../shared/metSculptures";
import type { PoseDescriptor } from "../pose-matching";
import { parsePoseCatalog, rankCatalogReferences } from "./poseCatalog";

const baseline = parsePoseCatalog(JSON.parse(readFileSync("docs/met-v1.json", "utf8")), "met");
const data = JSON.parse(readFileSync("public/reference-catalog/met-v2.json", "utf8"));
const entries = parsePoseCatalog(data, "met");

describe("Met pose pilot", () => {
  it("includes exactly the works accepted in the pilot audit", () => {
    const csv = (path: string) => readFileSync(path, "utf8").trim().split(/\r?\n/).slice(1);
    const rows = csv("docs/met-pilot-v2.csv");
    expect(rows.map((row) => row.split(",").slice(0, 3).join(","))).toEqual(
      csv("docs/met-pilot.csv"),
    );
    expect(rows).toHaveLength(1500);
    expect(rows).toHaveLength(data.analyzed);
    expect(new Set(rows.map((row) => row.split(",")[0])).size).toBe(rows.length);
    const ids = rows
      .filter((row) => row.split(",")[3] === "indexed")
      .map((row) => `met-${row.split(",")[0]}`);
    expect(entries.map((entry) => entry.reference.id)).toEqual(ids);
    const blocked = rows
      .map((row) => row.split(","))
      .filter((row) => row[4] === "1" && row[3] !== "indexed")
      .map((row) => Number(row[0]));
    expect(excludedMetSculptures).toEqual(new Set(blocked));
  });

  it("finds folded legs and a horizontal torso from synthetic profile views in the full index", () => {
    const profiles = {
      kneeling: [
        [0, -1.35],
        [0, -1],
        [0.1, -0.55],
        [0.4, -0.13],
        [0, 0],
        [0.5, 0.65],
        [-0.26, 0.7],
      ],
      reclining: [
        [-1.26, -0.53],
        [-0.9, -0.41],
        [-0.89, 0.04],
        [-0.5, 0.13],
        [0, 0],
        [0.83, 0.05],
        [1.65, 0.12],
      ],
    };
    for (const [name, [head, ...pairs]] of Object.entries(profiles)) {
      if (!head) throw new Error("Missing head");
      const pose: PoseDescriptor = {
        version: "pose-2d-v2",
        coordinates: [...head, ...pairs.flatMap((pair) => [...pair, ...pair])],
        visibility: Array(13).fill(1),
      };
      const nearest = rankCatalogReferences(entries, pose)
        .slice(0, 5)
        .map((r) => r.entry.reference.title);
      if (process.env.MET_REPORT)
        console.log(
          name,
          nearest.map((title) => title.slice(0, 55)),
        );
      expect(nearest.some((title) => title.toLowerCase().includes(name))).toBe(true);
    }
  });

  it("loads every unique indexed artwork with a scorable pose and Met attribution", () => {
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.length).toBe(data.images.length);
    expect(entries.length).toBeLessThanOrEqual(data.analyzed);
    for (const { reference, descriptors } of entries) {
      expect(reference.licenseName).toBe("CC0");
      expect(reference.landingUrl).toMatch(
        /^https:\/\/www\.metmuseum\.org\/art\/collection\/search\/\d+$/,
      );
      expect(descriptors.length).toBeGreaterThan(0);
    }
  });

  it("measures pose retrieval on explicit title groups with the seated text bonus disabled", () => {
    // Titles are weak labels, never inputs to this particular ranking.
    const groups = ["standing", "seated", "reclining", "kneeling"];
    const labelEntries = (pool: typeof entries) =>
      pool.flatMap((entry) => {
        const labels = groups.filter((group) =>
          new RegExp(group === "seated" ? "\\b(seated|sitting)\\b" : `\\b${group}\\b`, "i").test(
            entry.reference.title,
          ),
        );
        return labels.length === 1 && entry.descriptors.length === 1
          ? [{ ...entry, seatedContext: false, label: labels[0] }]
          : [];
      });
    const before = labelEntries(baseline);
    const after = labelEntries(entries);
    const evaluate = (probes: typeof before, gallery: typeof before) =>
      groups.map((label) => {
        const queries = probes.filter((item) => item.label === label);
        let first = 0;
        let topFive = 0;
        let anyFive = 0;
        for (const query of queries) {
          const pool = gallery.filter((item) => item.reference.id !== query.reference.id);
          const pose = query.descriptors[0];
          if (!pose) throw new Error("Missing indexed pose");
          const neighbors = rankCatalogReferences(pool, pose).slice(0, 5);
          const matches = neighbors.map((item) =>
            pool.some((p) => p === item.entry && p.label === label),
          );
          expect(neighbors).toHaveLength(5);
          if (matches[0]) first++;
          if (matches.some(Boolean)) anyFive++;
          topFive += matches.filter(Boolean).length;
        }
        return { label, queries: queries.length, first, anyFive, topFive };
      });
    const original = evaluate(before, before);
    const fixed = evaluate(before, after);
    expect(before).toHaveLength(44);
    expect(after.length).toBeGreaterThan(before.length);
    expect(original.map((row) => row.first)).toEqual([24, 5, 0, 0]);
    if (process.env.MET_REPORT) {
      console.log("Original queries against original gallery");
      console.table(original);
      console.log("Original queries against revised gallery");
      console.table(fixed);
      console.log("Revised queries against revised gallery");
      console.table(evaluate(after, after));
    }
  });
});
