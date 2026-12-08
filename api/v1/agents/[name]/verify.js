// GET /api/v1/agents/:name/verify  recompute every hash and parent link.
// If any stored node was edited after sealing, this is where it shows.
const L = require("../../../_lib");

module.exports = L.route(["GET"], async (req, res) => {
  const key = await L.authenticate(req, res, "agents:read");
  if (!key) return;
  const agent = await L.loadAgent(res, key, req.query.name);
  if (!agent) return;
  const nodes = await L.allNodes(agent);
  let parent = "0".repeat(64);
  let brokenAt = null, reason = null;
  for (const n of nodes) {
    const expect = L.sha256(JSON.stringify([n.index, n.kind, n.body, n.weight ?? null, n.parent, n.created]));
    if (n.parent !== parent) { brokenAt = n.id; reason = "parent_mismatch"; break; }
    if (n.hash !== expect) { brokenAt = n.id; reason = "hash_mismatch"; break; }
    parent = n.hash;
  }
  return L.send(res, 200, {
    object: "verification",
    agent: agent.name,
    valid: !brokenAt,
    nodes: nodes.length,
    head: nodes.length ? nodes[nodes.length - 1].hash : null,
    broken_at: brokenAt,
    reason,
    checked: new Date().toISOString(),
  });
});
