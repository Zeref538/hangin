import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// index.html repeats the text App.jsx draws first. If one changes alone, the page would flicker.
const words = (s) => s.replace(/<[^>]*>/g, " ").replace(/\{[^{}]*\}/g, " ").replace(/\s+/g, " ").trim();
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("index.html says what App.jsx draws first", () => {
  const html = read("../index.html"), app = words(read("./App.jsx"));
  const texts = [...html.match(/<div id="root">[^]*<\/div>\s*<script/)[0]
    .replace(/<noscript>[^]*?<\/noscript>/g, "").matchAll(/<(h1|p)\b[^>]*>([^]*?)<\/\1>/g)].map((m) => words(m[2]));
  assert.equal(texts.length, 6);
  for (const t of texts) assert.ok(app.includes(t), `not in App.jsx: ${t}`);
});
