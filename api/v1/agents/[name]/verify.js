// GET /api/v1/agents/:name/verify  recompute every hash and parent link.
// If any stored node was edited after sealing, this is where it shows.
// ?since=<hash>: a head you saved earlier (from verify, an export or a proof link).
// Answers whether that hash is still in the chain, so you know nothing before it
// was rewritten or cut, and how many nodes were added after it.
const L = require("../../../_lib");

module.exports = L.route(["GET"], async (req, res) => {
  const key = await L.authenticate(req, res, "agents:read");
  if (!key) return;
  const agent = await L.loadAgent(res, key, req.query.name);
  if (!agent) return;
  const nodes = await L.allNodes(agent);
  const chk = L.checkChain(nodes);
  let since;
  if (req.query.since !== undefined) {
    const h = String(req.query.since).toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(h)) return L.fail(res, 400, "invalid_request_error", "bad_since", "'since' must be a 64-character hex hash.");
    const at = nodes.findIndex((n) => n.hash === h);
    since = at < 0
      ? { hash: h, found: false, note: "This hash is not in the chain. Either it came from another agent, or the history before it was rewritten." }
      : { hash: h, found: true, at: nodes[at].id, appended: nodes.length - 1 - at };
  }
  return L.send(res, 200, {
    object: "verification",
    agent: agent.name,
    valid: chk.valid,
    nodes: nodes.length,
    head: nodes.length ? nodes[nodes.length - 1].hash : null,
    broken_at: chk.broken_at,
    reason: chk.reason,
    redacted: chk.redacted,
    ...(since ? { since } : {}),
    checked: new Date().toISOString(),
  });
});
