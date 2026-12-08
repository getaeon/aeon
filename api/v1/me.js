// GET /api/v1/me  which key is this, and what can it do?
const L = require("../_lib");

module.exports = L.route(["GET"], async (req, res) => {
  const key = await L.authenticate(req, res);
  if (!key) return;
  const agents = await L.redis("SCARD", "agents:" + key.id);
  return L.send(res, 200, {
    id: key.id,
    object: "api_key",
    name: key.name,
    env: key.env,
    scopes: key.scopes,
    last4: key.last4,
    created: new Date(key.created).toISOString(),
    expires: key.expires ? new Date(key.expires).toISOString() : null,
    usage: { agents, agents_limit: L.LIMITS.agentsPerKey, requests_per_minute: L.LIMITS.perMinute },
  });
});
