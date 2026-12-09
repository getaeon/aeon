// POST /api/keys/rotate  { id, revoke_token, grace_minutes? }
// Swaps the secret behind a key. The key id, its agents, scopes and expiry stay.
// The old secret keeps working for grace_minutes (0, 15, 60 or 1440; default 60)
// so running agents can switch over, then stops. The old revoke token stops at once.
const L = require("../_lib");

const GRACE = [0, 15, 60, 1440];

module.exports = L.route(["POST"], async (req, res, b) => {
  const id = String(b.id || "");
  const token = String(b.revoke_token || "");
  if (!id || !token) return L.fail(res, 400, "invalid_request_error", "missing_fields", "Send both 'id' and 'revoke_token'.");
  const grace = Number(b.grace_minutes ?? 60);
  if (!GRACE.includes(grace)) return L.fail(res, 400, "invalid_request_error", "bad_grace", "grace_minutes must be 0, 15, 60 or 1440.");

  const oldHash = await L.redis("GET", "keyid:" + id);
  const key = oldHash ? await L.getJSON("key:" + oldHash) : null;
  if (!key) return L.fail(res, 404, "invalid_request_error", "key_not_found", "No key with that id.");
  if (key.revokeHash !== L.sha256(token)) return L.fail(res, 403, "permission_error", "bad_revoke_token", "That revoke token doesn't match this key.");
  if (key.revoked) return L.fail(res, 409, "invalid_request_error", "key_revoked", "This key is revoked. Create a new one instead.");
  if (key.expires && Date.now() > key.expires) return L.fail(res, 409, "invalid_request_error", "key_expired", "This key has expired. Create a new one instead.");

  // a secret still in its grace window from an earlier rotation ends now
  if (key.prevHash) await L.redis("DEL", "key:" + key.prevHash);

  const secret = L.newSecret(key.env);
  const revokeToken = "rvk_" + L.rand(32);
  const newHash = L.sha256(secret);
  const now = Date.now();
  const fresh = {
    ...key,
    last4: secret.slice(-4),
    revokeHash: L.sha256(revokeToken),
    rotated: now,
    rotations: (key.rotations || 0) + 1,
    prevHash: grace ? oldHash : null,
  };
  delete fresh.retires;
  await L.setJSON("key:" + newHash, fresh);
  await L.redis("SET", "keyid:" + id, newHash);

  const retires = grace ? now + grace * 60000 : null;
  if (grace) {
    await L.setJSON("key:" + oldHash, { ...key, revokeHash: null, prevHash: null, retires });
    await L.redis("EXPIRE", "key:" + oldHash, grace * 60 + 60);
  } else {
    await L.redis("DEL", "key:" + oldHash);
  }

  return L.send(res, 200, {
    id,
    object: "api_key",
    name: key.name,
    env: key.env,
    scopes: key.scopes,
    secret,
    revoke_token: revokeToken,
    last4: fresh.last4,
    rotations: fresh.rotations,
    old_secret_until: retires ? new Date(retires).toISOString() : null,
    expires: key.expires ? new Date(key.expires).toISOString() : null,
    note: grace
      ? `The old secret works until ${new Date(retires).toISOString()}. The old revoke token no longer works.`
      : "The old secret stopped working just now. The old revoke token no longer works.",
  });
});
