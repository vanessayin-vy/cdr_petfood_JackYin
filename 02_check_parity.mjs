// CDAR 2026 · Capstone Deployment · Team 01
// 02_check_parity.mjs—the gate. Run it before every deploy.
//
// Prof. Sungjong Roh, PhD (talktoroh.com) · SMU · sroh@smu.edu.sg
// Academic Director, Master of Science in Business Artificial Intelligence (MB+AI)
//
//   cd app && npm run parity
//
// Team 01, this file lives INSIDE app/ on purpose. Vercel copies only the Root
// Directory into its build container, so a gate that sits one level up is simply
// absent when the build runs, and the deployment sails through unchecked. A check
// that does not travel with the thing it guards is not a gate.
//
// WHAT IT CHECKS, AND WHY IT MATTERS FOR YOUR PROJECT
//
// You now have two copies of your forecast: the .rds your report was rendered
// from, and the .json your website serves. The day those two disagree, your site
// shows a stakeholder a number your report does not support, and nothing on the
// page will say so. This script re-reads 400 rows that R wrote down and confirms
// the browser's copy still holds the same values.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(join(here, "src", "model", f), "utf8"));

const card = read("forecast_card.json");
const fx = read("parity_fixtures.json");

// The card's series is a flat table. Index it the way the app will, so this
// tests the lookup the UI actually performs rather than a convenient shortcut.
const key = (c, s, y) => `${c}||${s}||${y}`;
const index = new Map(card.series.map((r) => [key(r.country, r.subcategory, r.year), r]));

let failures = [];
for (const [i, c] of fx.cases.entries()) {
  const got = index.get(key(c.country, c.subcategory, c.year));
  if (!got) {
    failures.push({ i, why: "row missing from the card entirely", c });
    continue;
  }
  for (const field of ["volume", "lo95", "hi95", "type"]) {
    const a = got[field] ?? null;
    const b = c[field] ?? null;
    if (a !== b) failures.push({ i, why: `${field}: card=${a} R=${b}`, c });
  }
}

// A card that has lost rows is as wrong as one that has changed them, and it is
// easier to miss because every row you do look at is correct.
const covered = new Set(card.series.map((r) => key(r.country, r.subcategory, r.year)));

console.log(`Card rows          : ${card.series.length}`);
console.log(`Fixtures compared  : ${fx.cases.length}`);
console.log(`Distinct keys      : ${covered.size}`);
console.log(`Segments           : ${card.segments.length}`);
console.log(`Interval level     : ${card.meta.conf_level} (${card.meta.conf_method})`);

if (covered.size !== card.series.length) {
  console.error(`\nDUPLICATE KEYS: ${card.series.length - covered.size} rows share a ` +
    `country/subcategory/year. The chart would draw whichever one it met last.`);
  process.exit(1);
}

if (failures.length) {
  console.error(`\nPARITY FAILED on ${failures.length} check(s).`);
  for (const f of failures.slice(0, 6)) {
    console.error(`  #${f.i} ${f.why}`);
    console.error(`      ${f.c.country} / ${f.c.subcategory} / ${f.c.year}`);
  }
  process.exit(1);
}

console.log("\nPARITY PASSED. The browser and the .rds agree.");
