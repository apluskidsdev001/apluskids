import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const source = fs.readFileSync(new URL("../src/components/admin/directory/mapGeometry.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const evaluated = { exports: {} };
new Function("module", "exports", compiled)(evaluated, evaluated.exports);
const { prepareMapRegion, pointIsInRegion, regionPreviewViewBox } = evaluated.exports;
const map = JSON.parse(fs.readFileSync(new URL("../public/maps/sri-lanka.json", import.meta.url), "utf8"));

for (const [level, expected] of [["province", 9], ["district", 25]]) {
  test(`all ${expected} ${level} labels stay inside the real boundaries and previews include the full area`, () => {
    assert.equal(map[level].length, expected);
    for (const region of map[level]) {
      const prepared = prepareMapRegion(region);
      assert.ok(prepared.label.radius > 0, `${region.name} needs an interior label`);
      assert.ok(pointIsInRegion(prepared.label, region.path), `${region.name} label must be inside its boundary`);
      const [x, y, width, height] = regionPreviewViewBox(prepared).split(" ").map(Number);
      const bounds = prepared.bounds;
      assert.ok(x < bounds.x && y < bounds.y);
      assert.ok(x + width > bounds.x + bounds.width && y + height > bounds.y + bounds.height);
    }
  });
}

test("labels avoid holes, concave gaps and water between islands", () => {
  for (const path of [
    "M0,0 L100,0 L100,20 L20,20 L20,100 L0,100 Z",
    "M0,0 L100,0 L100,100 L0,100 Z M20,20 L80,20 L80,80 L20,80 Z",
    "M0,0 L20,0 L20,20 L0,20 Z M80,80 L100,80 L100,100 L80,100 Z",
  ]) {
    const { label } = prepareMapRegion({ code: "test", name: "Test boundary", path });
    assert.ok(label.x < 20 || label.y < 20 || label.x > 80 || label.y > 80, "The label must avoid the central gap");
    assert.ok(label.radius > 9 && pointIsInRegion(label, path));
  }
});

test("unsupported or empty geometry fails explicitly instead of placing misleading labels", () => {
  for (const path of ["", "M0,0 L0,0 Z", "M0,0 C10,0 20,0 30,30 Z"]) {
    assert.throws(() => prepareMapRegion({ code: "test", name: "Invalid boundary", path }));
  }
});
