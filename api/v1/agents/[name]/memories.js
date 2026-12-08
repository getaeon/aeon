// POST /api/v1/agents/:name/memories  seal a memory { body, kind?, weight? }
// GET  /api/v1/agents/:name/memories  recall: ?q=search&limit=10 (no q = newest first)
const L = require("../../../_lib");

module.exports = L.route(["GET", "POST"], async (req, res, b) => {
  const name = req.query.name;
  if (req.method === "GET") {
    const key = await L.authenticate(req, res, "agents:read");
    if (!key) return;
    const agent = await L.loadAgent(res, key, name);
    if (!agent) return;
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const q = String(req.query.q || "").trim();
    const nodes = await L.allNodes(agent);
    if (!q) {
      const data = nodes.filter((n) => L.MEMORY_KINDS.includes(n.kind)).reverse().slice(0, limit);
      return L.send(res, 200, { object: "list", agent: agent.name, data, total: data.length });
    }
    const data = L.rank(nodes, q).slice(0, limit).map((r) => ({ ...r.node, score: r.score, matched: r.matched }));
    return L.send(res, 200, { object: "list", agent: agent.name, query: q, data, total: data.length });
  }

  const key = await L.authenticate(req, res, "agents:write");
  if (!key) return;
  const agent = await L.loadAgent(res, key, name);
  if (!agent) return;
  const text = String(b.body || "").trim();
  if (!text) return L.fail(res, 400, "invalid_request_error", "missing_body", "Send the memory text as 'body'.");
  if (text.length > L.LIMITS.bodyChars) return L.fail(res, 400, "invalid_request_error", "body_too_long", `Memories are capped at ${L.LIMITS.bodyChars} characters.`);
  const kind = b.kind ? String(b.kind) : "note";
  if (!L.MEMORY_KINDS.includes(kind)) return L.fail(res, 400, "invalid_request_error", "bad_kind", `kind must be one of: ${L.MEMORY_KINDS.join(", ")}.`);
  const weight = b.weight === undefined ? 0.5 : Number(b.weight);
  if (!(weight >= 0 && weight <= 1)) return L.fail(res, 400, "invalid_request_error", "bad_weight", "weight must be a number from 0 to 1.");
  try {
    const node = await L.appendNode(agent, kind, { body: text, weight });
    return L.send(res, 201, { object: "memory", agent: agent.name, ...node });
  } catch (e) {
    if (e.code === "lattice_full") return L.fail(res, 403, "permission_error", "lattice_full", `This agent holds the maximum of ${L.LIMITS.nodesPerAgent} nodes.`);
    throw e;
  }
});
