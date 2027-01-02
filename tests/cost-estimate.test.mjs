import * as esbuild from "esbuild";
import assert from "node:assert/strict";
const out = await esbuild.build({ entryPoints: [new URL("../src/domain/costEstimate.ts", import.meta.url).pathname], bundle: true, write: false, format: "esm" });
const m = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const base = { price: 0, ownerContribution: 0, landValuation: 2_000_000, buildingValuation: 500_000, buildingReduced: false, useScrivener: true, clearance: 300_000, includeClearance: true, demolition: 0, includeDemolition: false, renovation: 0 };
let r = m.estimateCosts(base);
const get = (k) => r.lines.find((l) => l.key === k).amount;
assert.equal(get("registration"), 30_000 + 10_000);          // 200万×1.5% + 50万×2%
assert.equal(get("acquisition"), 30_000 + 15_000);            // 200万×1/2×3% + 50万×3%
assert.equal(r.total, 40_000 + 50_000 + 45_000 + 300_000);
r = m.estimateCosts({ ...base, buildingReduced: true }); assert.equal(get("registration"), 30_000 + 1_500);
r = m.estimateCosts({ ...base, landValuation: 90_000, buildingValuation: 100_000 }); assert.equal(get("acquisition"), 0, "免税点");
r = m.estimateCosts({ ...base, landValuation: null }); assert.equal(get("registration"), null); assert.equal(r.taxesKnown, false); assert.equal(r.total, 50_000 + 300_000);
r = m.estimateCosts({ ...base, ownerContribution: 1_000_000, landValuation: null }); assert.equal(r.total, 350_000 - 1_000_000);
assert.equal(m.clearanceEstimate("3DK"), 300_000); assert.equal(m.clearanceEstimate("1K"), 50_000); assert.equal(m.clearanceEstimate("5DK"), 400_000);
const d = m.defaultCostInput({ price: 980000, ownerContribution: 0, buildingArea: "86", structure: "木造", floorPlan: "3DK", leftovers: "", occupancy: "空き家" });
assert.equal(d.demolition, 1_040_000); assert.equal(d.includeClearance, true);
console.log("cost tests OK");
