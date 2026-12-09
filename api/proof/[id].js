// GET /api/proof/:id  public, no key needed. Returns one agent's chain and the
// result of checking it. Only exists while the owner keeps the share link on.
const L = require("../_lib");

module.exports = L.route(["GET"], async (req, res) => {
  const id = String(req.query.id || "");
  const nf = () => L.fail(res, 404, "invalid_request_error", "proof_not_found", "This proof link doesn't exist or was turned off by its owner.");
  if (!/^prf_[0-9A-Za-z]{20}$/.test(id)) return nf();

  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  const rl = "prl:" + L.sha256(ip).slice(0, 16) + ":" + Math.floor(Date.now() / 60000);
  const used = await L.redis("INCR", rl);
  if (used === 1) await L.redis("EXPIRE", rl, 70);
  if (used > 120) return L.fail(res, 429, "rate_limit_error", "rate_limited", "Too many requests. Try again in a minute.");

  const p = await L.getJSON("proof:" + id);
  if (!p) return nf();
  const agent = await L.getJSON(p.agentKey);
  if (!agent || !agent.share || agent.share.id !== id) return nf();
  const nodes = await L.redis("LRANGE", L.nodesKey(agent.id), 0, -1).then((l) => l.map((s) => JSON.parse(s)));
  const chk = L.checkChain(nodes);

  return L.send(res, 200, {
    object: "proof",
    id,
    agent: agent.name,
    created: agent.created,
    shared: agent.share.created,
    bodies: p.bodies,
    nodes: nodes.map((n) => {
      const out = { id: n.id, index: n.index, kind: n.kind, parent: n.parent, created: n.created, hash: n.hash };
      if (n.redacted) out.redacted = n.redacted;
      else if (p.bodies) { out.body = n.body; out.weight = n.weight ?? null; }
      return out;
    }),
    verification: { valid: chk.valid, nodes: nodes.length, head: nodes.length ? nodes[nodes.length - 1].hash : null, broken_at: chk.broken_at, reason: chk.reason, redacted: chk.redacted, checked: new Date().toISOString() },
  });
});
