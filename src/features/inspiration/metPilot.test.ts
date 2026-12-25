/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsePoseCatalog, rankCatalogReferences } from "./poseCatalog";

const data = JSON.parse(readFileSync("public/reference-catalog/met-v1.json", "utf8"));
const entries = parsePoseCatalog(data, "met");

describe("Met pose pilot", () => {
  it("includes exactly the works accepted in the pilot audit", () => {
    const rows = readFileSync("docs/met-pilot.csv", "utf8").trim().split(/\r?\n/).slice(1);
    expect(rows).toHaveLength(data.analyzed);
    expect(new Set(rows.map((row) => row.split(",")[0])).size).toBe(rows.length);
    const ids = rows
      .filter((row) => row.endsWith(",indexed"))
      .map((row) => `met-${row.split(",")[0]}`);
    expect(entries.map((entry) => entry.reference.id)).toEqual(ids);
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
    const labeled = entries.flatMap((entry) => {
      const labels = groups.filter((group) =>
        new RegExp(group === "seated" ? "\\b(seated|sitting)\\b" : `\\b${group}\\b`, "i").test(
          entry.reference.title,
        ),
      );
      return labels.length === 1 && entry.descriptors.length === 1
        ? [{ ...entry, seatedContext: false, label: labels[0] }]
        : [];
    });
    const report = groups.map((label) => {
      const queries = labeled.filter((item) => item.label === label);
      let first = 0;
      let topFive = 0;
      for (const query of queries) {
        const pool = labeled.filter((item) => item !== query);
        const pose = query.descriptors[0];
        if (!pose) throw new Error("Missing indexed pose");
        const neighbors = rankCatalogReferences(pool, pose).slice(0, 5);
        const matches = neighbors.map((item) => queries.some((q) => q === item.entry));
        expect(neighbors).toHaveLength(5);
        if (matches[0]) first++;
        topFive += matches.filter(Boolean).length;
      }
      return {
        label,
        queries: queries.length,
        first,
        topFive,
        otherCandidates: labeled.length - 1,
      };
    });
    expect(labeled.length).toBeGreaterThan(5);
    if (process.env.MET_REPORT) console.table(report);
  });
});
