// GET /api/v1/agents/:name/export  the agent's whole record as one JSON file.
// Every node with its hash and parent, so the file can be checked offline with
// tools/verify-export.js, without a key and without trusting this server.
const L = require("../../../_lib");

module.exports = L.route(["GET"], async (req, res) => {
  const key = await L.authenticate(req, res, "agents:read");
  if (!key) return;
  const agent = await L.loadAgent(res, key, req.query.name);
  if (!agent) return;
  const nodes = await L.allNodes(agent);
  const chk = L.checkChain(nodes);
  const exported = new Date().toISOString();
  if (req.query.download === "1") {
    res.setHeader("Content-Disposition", `attachment; filename="aeon-${agent.name}-${exported.slice(0, 10)}.json"`);
  }
  return L.send(res, 200, {
    object: "export",
    format: "aeon-export-1",
    hash_rule: "sha256(JSON.stringify([index, kind, body, weight ?? null, parent, created])), parent of n_0 is 64 zeros",
    agent: { name: agent.name, persona: agent.persona, created: agent.created },
    exported,
    head: nodes.length ? nodes[nodes.length - 1].hash : null,
    check: { valid: chk.valid, broken_at: chk.broken_at, reason: chk.reason, redacted: chk.redacted },
    nodes,
  });
});
