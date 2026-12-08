// GET /api/health  is the API up, and is its database connected?
const L = require("./_lib");

module.exports = L.route(["GET"], async (req, res) => {
  let storage = L.storageReady() ? "connected" : "not_configured";
  if (storage === "connected") {
    try { await L.redis("INCR", "health:pings"); } catch (e) { storage = "error"; }
  }
  return L.send(res, storage === "connected" ? 200 : 503, {
    status: storage === "connected" ? "ok" : "degraded",
    storage,
    version: "v1",
    time: new Date().toISOString(),
  });
});
