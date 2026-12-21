// Refresh dependencies first, so updates deep in the module graph also
// change the URL of main.js. HTML is always the entry point on Pages.
const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync } = require("node:fs");
const { dirname, join } = require("node:path");
const check = process.argv.includes("--check");
const revisions = new Map();
const visiting = new Set();
function revise(path) {
  if (revisions.has(path)) return revisions.get(path);
  if (visiting.has(path)) throw Error("Circular import " + path);
  visiting.add(path);
  const source = readFileSync(path, "utf8");
  const pattern = path.endsWith(".html") ? /((?:href|src)=")([\w./-]+\.(?:js|css))(?:\?v=\w+)?"/g
    : /(from ")(\.\.?\/[\w./-]+\.js)(?:\?v=\w+)?"/g;
  const updated = source.replace(pattern, (_, prefix, rel) =>
    `${prefix}${rel}?v=${revise(join(dirname(path), rel))}"`);
  if (updated !== source) {
    if (check) throw Error("Stale file reference in " + path + ". Run npm run revision");
    writeFileSync(path, updated);
  }
  const version = createHash("sha256").update(updated).digest("hex").slice(0, 12);
  revisions.set(path, version);
  visiting.delete(path);
  return version;
}
revise("index.html");
console.log("Checked " + revisions.size + " files");
