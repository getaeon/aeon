#!/usr/bin/env node
// Checks an AEON export file on your own machine. No key, no network.
//   node tools/verify-export.js aeon-myagent-2026-12-10.json
// Recomputes every hash and parent link. A redacted node has no text left, so
// only its parent link is checked; the next node's hash still covers its hash.
const fs = require("fs");
const crypto = require("crypto");

const file = process.argv[2];
if (!file) { console.error("usage: node verify-export.js <export.json>"); process.exit(2); }
const data = JSON.parse(fs.readFileSync(file, "utf8"));
if (data.format !== "aeon-export-1" || !Array.isArray(data.nodes)) { console.error("Not an AEON export file."); process.exit(2); }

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
