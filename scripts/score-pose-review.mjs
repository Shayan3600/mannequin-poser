// Re-score the pooled contact sheets without any image downloads.
import { readFile } from "node:fs/promises";

function evaluate(key, grades, k) {
  const scores = {};
  let variants;
  for (const [name, item] of Object.entries(key.cases)) {
    const current = Object.keys(item.orders).sort();
    if (!current.length || (variants && JSON.stringify(current) !== JSON.stringify(variants)))
      throw Error("Unpaired comparisons");
    variants = current;
    const labels = grades[name];
    if (!labels || labels.length !== item.pool.length || labels.some((n) => ![0, 1, 2].includes(n)))
      throw Error(`Incomplete ratings for ${name}`);
    if (new Set(item.pool).size !== item.pool.length) throw Error("Repeated pooled image");
    for (const [variant, order] of Object.entries(item.orders)) {
      if (
        order.length < k ||
        new Set(order).size !== order.length ||
        order.some((i) => !Number.isInteger(i) || i < 1 || i > labels.length)
      )
        throw Error("Invalid ranking");
      scores[variant] ??= {
        close: 0,
        partial: 0,
        wrong: 0,
        judgments: 0,
        hit: 0,
        closeFirst: 0,
        cases: 0,
        mean: 0,
      };
      const row = scores[variant];
      const observed = order.slice(0, k).map((i) => labels[i - 1]);
      for (const grade of observed) {
        if (grade === 2) row.close++;
        if (grade === 1) row.partial++;
        if (grade === 0) row.wrong++;
        row.judgments++;
      }
      row.hit += Number(observed.includes(2));
      row.closeFirst += Number(observed[0] === 2);
      row.cases++;
      row.mean = Number(((row.close * 2 + row.partial) / row.judgments).toFixed(3));
    }
  }
  return scores;
}

for (const file of process.argv.slice(2)) {
  const { key, ratings } = JSON.parse(await readFile(file, "utf8"));
  if (!key?.limit || !Array.isArray(ratings) || !ratings.length) throw Error("No grades");
  for (const [i, grades] of ratings.entries()) {
    console.log(file, "review", i + 1);
    for (const k of new Set([Math.min(5, key.limit), key.limit])) {
      console.log("Top", k);
      console.table(evaluate(key, grades, k));
    }
  }
}
