import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const utilsRoot = new URL("../src/utils/", import.meta.url);
function loadUtil(name, mocks = {}) {
  const source = fs.readFileSync(new URL(name, utilsRoot), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", compiled)(
    (key) => {
      if (key in mocks) return mocks[key];
      throw new Error(`Unexpected require: ${key}`);
    },
    mod,
    mod.exports,
  );
  return mod.exports;
}

const { safeHref, safeReturnPath, safeMediaUrl, safeEmbedVideoUrl } = loadUtil("safeUrl.ts", {
  "@/utils/sitePath": { sitePath: (v) => v },
});
const { sanitizeSpreadsheetText, sanitizeCsvCell, sanitizeSpreadsheetXml } = loadUtil("exportSanitizer.ts");

test("safeHref allows relative, anchor, http/https, optional mailto/tel and blocks javascript/data/protocol-relative", () => {
  assert.equal(safeHref("/watch"), "/watch");
  assert.equal(safeHref("#contact"), "#contact");
  assert.equal(safeHref("https://apluskids.lk/info"), "https://apluskids.lk/info");
  assert.equal(safeHref("mailto:hello@apluskids.lk"), "#");
  assert.equal(safeHref("mailto:hello@apluskids.lk", "#", { allowContact: true }), "mailto:hello@apluskids.lk");
  assert.equal(safeHref("tel:+94112223344", "#", { allowContact: true }), "tel:+94112223344");

  for (const bad of [
    "javascript:alert(1)",
    "   JaVaScRiPt:void(0)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "//evil.example/phish",
    "/\\evil.example",
    "file:///etc/passwd",
  ]) {
    assert.equal(safeHref(bad, "#"), "#", `Expected fallback for ${bad}`);
  }
});

test("safeReturnPath prevents open redirects via protocol-relative or external URLs", () => {
  assert.equal(safeReturnPath("/admin/youtube?tab=keys"), "/admin/youtube?tab=keys");
  assert.equal(safeReturnPath("//evil.example/steal"), "/profile/");
  assert.equal(safeReturnPath("https://evil.example/steal"), "/profile/");
  assert.equal(safeReturnPath("/\\evil.example"), "/profile/");
});

test("safeMediaUrl allows root-relative, http/https and blocks javascript/data/protocol-relative", () => {
  assert.equal(safeMediaUrl("/api/v1/site-media/abc.png"), "/api/v1/site-media/abc.png");
  assert.equal(safeMediaUrl("https://cdn.apluskids.lk/banner.jpg"), "https://cdn.apluskids.lk/banner.jpg");
  assert.equal(safeMediaUrl("javascript:alert(1)"), "");
  assert.equal(safeMediaUrl("//evil.example/x.png"), "");
  assert.equal(safeMediaUrl("data:image/svg+xml,<svg/>"), "");
});

test("safeEmbedVideoUrl only permits exact YouTube, Vimeo, and Google Drive preview hosts", () => {
  assert.equal(
    safeEmbedVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1",
  );
  assert.equal(
    safeEmbedVideoUrl("https://youtu.be/dQw4w9WgXcQ"),
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1",
  );
  assert.equal(
    safeEmbedVideoUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view"),
    "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview",
  );
  for (const spoof of [
    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://evil.example/youtube.com/embed/dQw4w9WgXcQ",
    "https://drive.google.com.attacker.test/file/d/1234567890/view",
    "javascript:alert(1)",
  ]) {
    assert.equal(safeEmbedVideoUrl(spoof), null, `Expected rejection for ${spoof}`);
  }
});

test("exportSanitizer neutralizes single-line and multiline CSV/Excel formula payloads", () => {
  assert.equal(sanitizeSpreadsheetText("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(sanitizeSpreadsheetText("Safe\n=CMD('calc')"), "Safe\n'=CMD('calc')");
  assert.equal(sanitizeSpreadsheetText("Safe\r\n  +2+2\r-3"), "Safe\n'  +2+2\n'-3");
  assert.equal(sanitizeCsvCell("a\"b\n@HYPERLINK"), "\"a\"\"b\n'@HYPERLINK\"");
  assert.equal(sanitizeSpreadsheetXml("<tag>\n=1+1"), "&lt;tag&gt;\n&apos;=1+1");
});
