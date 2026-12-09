// GET /api/v1/agents/:name/verify  recompute every hash and parent link.
// If any stored node was edited after sealing, this is where it shows.
const L = require("../../../_lib");

module.exports = L.route(["GET"], async (req, res) => {
  const key = await L.authenticate(req, res, "agents:read");
  if (!key) return;
  const agent = await L.loadAgent(res, key, req.query.name);
  if (!agent) return;
  const nodes = await L.allNodes(agent);
  const chk = L.checkChain(nodes);
  return L.send(res, 200, {
    object: "verification",
    agent: agent.name,
    valid: chk.valid,
    nodes: nodes.length,
    head: nodes.length ? nodes[nodes.length - 1].hash : null,
    broken_at: chk.broken_at,
    reason: chk.reason,
    redacted: chk.redacted,
    checked: new Date().toISOString(),
  });
});
