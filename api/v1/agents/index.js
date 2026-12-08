// GET  /api/v1/agents  list this key's agents
// POST /api/v1/agents  create one { name, persona }
const L = require("../../_lib");

const view = (a) => ({
  id: a.id,
  object: "agent",
  name: a.name,
  persona: a.persona,
  nodes: a.nodes,
  head: a.head,
  created: a.created,
});

module.exports = L.route(["GET", "POST"], async (req, res, b) => {
  if (req.method === "GET") {
    const key = await L.authenticate(req, res, "agents:read");
    if (!key) return;
    const names = await L.redis("SMEMBERS", "agents:" + key.id);
    const agents = (await Promise.all(names.map((n) => L.getJSON(L.agentKey(key.id, n))))).filter(Boolean);
    agents.sort((x, y) => (x.created < y.created ? 1 : -1));
    return L.send(res, 200, { object: "list", data: agents.map(view), total: agents.length, limit: L.LIMITS.agentsPerKey });
  }

  const key = await L.authenticate(req, res, "agents:write");
  if (!key) return;
  const name = String(b.name || "").trim();
  if (!L.NAME_RE.test(name)) return L.fail(res, 400, "invalid_request_error", "bad_name", "Name must be 2 to 40 characters: letters, numbers, '-' or '_', starting with a letter or number.");
  const persona = String(b.persona || "").trim();
  if (persona.length > 600) return L.fail(res, 400, "invalid_request_error", "persona_too_long", "Keep the persona under 600 characters.");
  const k = L.agentKey(key.id, name);
  if (await L.getJSON(k)) return L.fail(res, 409, "invalid_request_error", "agent_exists", `You already have an agent called '${name}'.`);
  if ((await L.redis("SCARD", "agents:" + key.id)) >= L.LIMITS.agentsPerKey) {
    return L.fail(res, 403, "permission_error", "agent_limit", `Each key can hold ${L.LIMITS.agentsPerKey} agents.`);
  }

  const agent = {
    id: "agt_" + L.rand(14),
    name: name.toLowerCase(),
    persona: persona || null,
    nodes: 0,
    head: null,
    created: new Date().toISOString(),
    _key: k,
  };
  await L.setJSON(k, L.stripPrivate(agent));
  await L.redis("SADD", "agents:" + key.id, agent.name);
  const origin = await L.appendNode(agent, "origin", { body: persona || `Agent ${agent.name} was created.`, weight: 1 });
  return L.send(res, 201, { ...view(agent), origin: { id: origin.id, hash: origin.hash } });
});
