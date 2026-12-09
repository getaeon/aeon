// /api/v1/agents/:name/share  a public, read-only proof link for one agent.
//   POST   create the link (or return the existing one). Body: { "bodies": true|false }
//   GET    show the current link, if any
//   DELETE turn the link off. The old URL stops working right away.
// With bodies:false the page shows kinds, hashes and links only, not what was said.
const L = require("../../../_lib");

const SITE = "https://www.getaeon.dev";
const view = (agent) => agent.share
  ? { object: "share", agent: agent.name, id: agent.share.id, url: `${SITE}/proof.html?id=${agent.share.id}`, api: `${SITE}/api/proof/${agent.share.id}`, bodies: agent.share.bodies, created: agent.share.created }
  : { object: "share", agent: agent.name, id: null, url: null, bodies: null, created: null };

module.exports = L.route(["GET", "POST", "DELETE"], async (req, res, b) => {
  const key = await L.authenticate(req, res, req.method === "GET" ? "agents:read" : "agents:write");
  if (!key) return;
  const agent = await L.loadAgent(res, key, req.query.name);
  if (!agent) return;

  if (req.method === "GET") return L.send(res, 200, view(agent));

  if (req.method === "DELETE") {
    if (agent.share) {
      await L.redis("DEL", "proof:" + agent.share.id);
      delete agent.share;
      await L.setJSON(agent._key, L.stripPrivate(agent));
    }
    return L.send(res, 200, { ...view(agent), deleted: true });
  }

  if (b.bodies !== undefined && typeof b.bodies !== "boolean") {
    return L.fail(res, 400, "invalid_request_error", "invalid_bodies", "'bodies' must be true or false.");
  }
  const bodies = b.bodies === true;
  if (agent.share && agent.share.bodies === bodies) return L.send(res, 200, view(agent));
  if (agent.share) await L.redis("DEL", "proof:" + agent.share.id);
  const id = "prf_" + L.rand(20);
  agent.share = { id, bodies, created: new Date().toISOString() };
  await L.setJSON("proof:" + id, { agentKey: agent._key, bodies });
  await L.setJSON(agent._key, L.stripPrivate(agent));
  return L.send(res, 201, view(agent));
});
