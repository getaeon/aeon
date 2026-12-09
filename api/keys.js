// POST   /api/keys  create a test key (no account needed, rate-limited per IP)
// DELETE /api/keys  revoke a key with { id, revoke_token }
// POST   /api/keys/rotate  swap the secret, see keys/rotate.js
const L = require("./_lib");

const SCOPES = ["agents:read", "agents:write", "audit:run"];

function clientIp(req) {
  const xf = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xf || req.headers["x-real-ip"] || (req.socket && req.socket.remoteAddress) || "unknown";
}

module.exports = L.route(["POST", "DELETE"], async (req, res, b) => {
  if (req.method === "DELETE") {
    const id = String(b.id || "");
    const token = String(b.revoke_token || "");
    if (!id || !token) return L.fail(res, 400, "invalid_request_error", "missing_fields", "Send both 'id' and 'revoke_token'.");
    const hash = await L.redis("GET", "keyid:" + id);
    const key = hash ? await L.getJSON("key:" + hash) : null;
    if (!key) return L.fail(res, 404, "invalid_request_error", "key_not_found", "No key with that id.");
    if (key.revokeHash !== L.sha256(token)) return L.fail(res, 403, "permission_error", "bad_revoke_token", "That revoke token doesn't match this key.");
    if (!key.revoked) {
      key.revoked = true;
      key.revokedAt = new Date().toISOString();
      await L.setJSON("key:" + hash, key);
      if (key.prevHash) await L.redis("DEL", "key:" + key.prevHash); // old secret still in its rotation grace window
    }
    return L.send(res, 200, { id: key.id, object: "api_key", revoked: true, revoked_at: key.revokedAt });
  }

  const name = String(b.name || "").trim().slice(0, 60) || "Untitled key";
  const env = b.env === "live" ? "live" : "test";
  if (env === "live") return L.fail(res, 403, "permission_error", "live_mode_unavailable", "Live keys switch on in Q1 2027. Create a test key for now.");
  const days = Number(b.expires_in_days ?? 90);
  if (![0, 30, 90, 365].includes(days)) return L.fail(res, 400, "invalid_request_error", "bad_expiry", "expires_in_days must be 0, 30, 90 or 365.");
  const scopes = Array.isArray(b.scopes) ? [...new Set(b.scopes.map(String))] : ["agents:read", "agents:write"];
  const unknown = scopes.filter((s) => !SCOPES.includes(s));
  if (unknown.length) return L.fail(res, 400, "invalid_request_error", "unknown_scope", `Unknown scope: ${unknown.join(", ")}. Use ${SCOPES.join(", ")}.`);
  if (!scopes.length) return L.fail(res, 400, "invalid_request_error", "no_scopes", "Pick at least one scope.");

  const day = new Date().toISOString().slice(0, 10);
  const ipKey = "kc:" + L.sha256(clientIp(req)).slice(0, 24) + ":" + day;
  const made = await L.redis("INCR", ipKey);
  if (made === 1) await L.redis("EXPIRE", ipKey, 90000);
  if (made > L.LIMITS.keysPerIpPerDay) return L.fail(res, 429, "rate_limit_error", "too_many_keys", `You've made ${L.LIMITS.keysPerIpPerDay} keys today from this network. Try again tomorrow.`);

  const secret = L.newSecret(env);
  const revokeToken = "rvk_" + L.rand(32);
  const hash = L.sha256(secret);
  const now = Date.now();
  const key = {
    id: "key_" + L.rand(14),
    name,
    env,
    scopes,
    last4: secret.slice(-4),
    created: now,
    expires: days ? now + days * 86400000 : null,
    revoked: false,
    revokeHash: L.sha256(revokeToken),
  };
  await L.setJSON("key:" + hash, key);
  await L.redis("SET", "keyid:" + key.id, hash);

  return L.send(res, 201, {
    id: key.id,
    object: "api_key",
    name,
    env,
    scopes,
    secret,
    revoke_token: revokeToken,
    last4: key.last4,
    created: new Date(now).toISOString(),
    expires: key.expires ? new Date(key.expires).toISOString() : null,
    note: "The secret is shown once. We only keep its SHA-256 hash.",
  });
});
