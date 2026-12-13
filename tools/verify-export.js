#!/usr/bin/env node
// Checks an AEON export file on your own machine. No key, no network.
//   node tools/verify-export.js aeon-myagent-2026-12-10.json
//   node tools/verify-export.js new.json --since old.json
// With --since, also checks that every node in the older export is still in the
// newer one, unchanged and in the same place: the record was only appended to.
// Recomputes every hash and parent link. A redacted node has no text left, so
// only its parent link is checked; the next node's hash still covers its hash.
const fs = require("fs");
const crypto = require("crypto");

const args = process.argv.slice(2);
const si = args.indexOf("--since");
const oldFile = si >= 0 ? args[si + 1] : null;
const file = args.find((a, i) => a !== "--since" && (si < 0 || i !== si + 1));
if (!file || (si >= 0 && !oldFile)) { console.error("usage: node verify-export.js <export.json> [--since <older-export.json>]"); process.exit(2); }
const load = (f) => {
  const d = JSON.parse(fs.readFileSync(f, "utf8"));
  if (d.format !== "aeon-export-1" || !Array.isArray(d.nodes)) { console.error(`${f}: not an AEON export file.`); process.exit(2); }
  return d;
};
const data = load(file);

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
let parent = "0".repeat(64), redacted = 0, bad = null;
for (const [i, n] of data.nodes.entries()) {
  if (n.index !== i) { bad = [n.id, "index_out_of_order"]; break; }
  if (n.parent !== parent) { bad = [n.id, "parent_mismatch"]; break; }
  if (n.redacted) redacted++;
  else if (n.hash !== sha256(JSON.stringify([n.index, n.kind, n.body, n.weight ?? null, n.parent, n.created]))) { bad = [n.id, "hash_mismatch"]; break; }
  parent = n.hash;
}
const last = data.nodes[data.nodes.length - 1];
if (!bad && last && last.redacted) bad = [last.id, "redacted_head"];
if (!bad && data.head !== (last ? last.hash : null)) bad = ["head", "head_mismatch"];

if (bad) {
  console.log(`BROKEN at ${bad[0]}: ${bad[1]}`);
  process.exit(1);
}
console.log(`OK  ${data.agent.name}: ${data.nodes.length} nodes, ${redacted} redacted, head ${parent.slice(0, 16)}…`);

if (oldFile) {
  const old = load(oldFile);
  if (old.agent.name !== data.agent.name) { console.log(`DIFFERENT AGENTS: ${old.agent.name} vs ${data.agent.name}`); process.exit(1); }
  if (old.nodes.length > data.nodes.length) { console.log(`CUT: the older export has ${old.nodes.length} nodes, this one ${data.nodes.length}`); process.exit(1); }
  for (const [i, o] of old.nodes.entries()) {
    if (o.hash !== data.nodes[i].hash) { console.log(`REWRITTEN at ${o.id}: its hash changed between the two exports`); process.exit(1); }
  }
  const n = data.nodes.length - old.nodes.length;
  console.log(`OK  append-only since ${oldFile}: nothing rewritten, ${n} node${n === 1 ? "" : "s"} added`);
}
