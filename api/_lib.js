// Shared helpers for the AEON API (Vercel Node functions, no dependencies).
// Storage: Upstash Redis over REST. Vercel's Upstash integration sets
// KV_REST_API_URL / KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL / _TOKEN).
const crypto = require("crypto");

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const DEV = process.env.AEON_DEV === "1";

const LIMITS = {
  perMinute: 60,          // requests per key per minute
  keysPerIpPerDay: 20,    // key creation, per IP
  agentsPerKey: 20,
  nodesPerAgent: 2000,
  bodyChars: 4000,
};

/* ---------------- storage ---------------- */
const mem = { kv: new Map(), exp: new Map() };
function memAlive(k) {
  const t = mem.exp.get(k);
  if (t && Date.now() > t) { mem.kv.delete(k); mem.exp.delete(k); }
  return mem.kv.has(k);
}
function memRedis([cmd, k, ...a]) {
  cmd = cmd.toUpperCase();
  const has = memAlive(k);
  switch (cmd) {
    case "GET": return has ? mem.kv.get(k) : null;
    case "SET": mem.kv.set(k, String(a[0])); mem.exp.delete(k); return "OK";
    case "DEL": { const n = has ? 1 : 0; mem.kv.delete(k); mem.exp.delete(k); return n; }
    case "INCR": { const v = (has ? Number(mem.kv.get(k)) : 0) + 1; mem.kv.set(k, String(v)); return v; }
    case "EXPIRE": if (has) mem.exp.set(k, Date.now() + Number(a[0]) * 1000); return has ? 1 : 0;
    case "TTL": return has ? Math.ceil(((mem.exp.get(k) || 0) - Date.now()) / 1000) : -2;
    case "RPUSH": { const l = has ? mem.kv.get(k) : []; l.push(...a.map(String)); mem.kv.set(k, l); return l.length; }
    case "LSET": { if (!has) throw new Error("ERR no such key"); const l = mem.kv.get(k); const i = Number(a[0]); if (i < 0 || i >= l.length) throw new Error("ERR index out of range"); l[i] = String(a[1]); return "OK"; }
    case "LLEN": return has ? mem.kv.get(k).length : 0;
    case "LRANGE": { if (!has) return []; const l = mem.kv.get(k); const s = Number(a[0]); let e = Number(a[1]); if (e < 0) e = l.length + e; return l.slice(s < 0 ? Math.max(0, l.length + s) : s, e + 1); }
    case "SADD": { const s = has ? mem.kv.get(k) : new Set(); let n = 0; a.forEach((v) => { if (!s.has(v)) { s.add(v); n++; } }); mem.kv.set(k, s); return n; }
    case "SMEMBERS": return has ? [...mem.kv.get(k)] : [];
    case "SCARD": return has ? mem.kv.get(k).size : 0;
    default: throw new Error("dev redis: unsupported " + cmd);
  }
}
const storageReady = () => Boolean((REDIS_URL && REDIS_TOKEN) || DEV);

async function redis(...cmd) {
  if (REDIS_URL && REDIS_TOKEN) {
    const r = await fetch(REDIS_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(cmd),
    });
    const j = await r.json();
    if (j.error) throw new Error("redis: " + j.error);
    return j.result;
  }
  if (DEV) return memRedis(cmd);
  const e = new Error("storage_not_configured");
  e.code = "storage_not_configured";
  throw e;
}
const getJSON = async (k) => { const v = await redis("GET", k); return v ? JSON.parse(v) : null; };
const setJSON = (k, v) => redis("SET", k, JSON.stringify(v));

/* ---------------- ids & hashing ---------------- */
const B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
function rand(len) {
  let out = "";
  while (out.length < len) {
    for (const b of crypto.randomBytes(len)) if (b < 248 && out.length < len) out += B62[b % 62];
  }
  return out;
}
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
// FNV-1a → 6 base62 chars; lets us reject typos before touching storage.
function checksum(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  let out = "";
  for (let i = 0; i < 6; i++) { out += B62[h % 62]; h = Math.floor(h / 62) || (h ^ 0x5bd1e995) >>> 0; }
  return out;
}
function newSecret(env) {
  const prefix = `aeon_sk_${env}_`;
  const body = rand(34);
  return prefix + body + checksum(prefix + body);
}
function validSecretShape(s) {
  const m = /^aeon_sk_(test|live)_([0-9A-Za-z]{34})([0-9A-Za-z]{6})$/.exec(s || "");
  return Boolean(m && checksum(`aeon_sk_${m[1]}_${m[2]}`) === m[3]);
}

/* ---------------- http ---------------- */
function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type");
  res.setHeader("Access-Control-Expose-Headers", "X-Request-Id,RateLimit-Limit,RateLimit-Remaining,RateLimit-Reset");
}
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body, null, 2));
}
const DOC = "https://getaeon.dev/docs#errors";
function fail(res, status, type, code, message) {
  send(res, status, { error: { type, code, message, doc_url: DOC } });
  return null;
}
function body(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body.trim()) {
    try { return JSON.parse(req.body); } catch (e) { return { __invalid: true }; }
  }
  return {};
}

// Wraps a handler: CORS, OPTIONS, request id, method check, storage errors.
function route(methods, fn) {
  return async (req, res) => {
    cors(res);
    res.setHeader("X-Request-Id", "req_" + rand(16));
    if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
    if (!methods.includes(req.method)) {
      res.setHeader("Allow", methods.join(", "));
      return fail(res, 405, "invalid_request_error", "method_not_allowed", `Use ${methods.join(" or ")} on this endpoint.`);
    }
    const b = body(req);
    if (b.__invalid) return fail(res, 400, "invalid_request_error", "invalid_json", "The request body isn't valid JSON.");
    try {
      return await fn(req, res, b);
    } catch (e) {
      if (e.code === "storage_not_configured") {
        return fail(res, 503, "api_error", "storage_not_configured", "The API is deployed but its database isn't connected yet. The site owner needs to add Upstash Redis in Vercel.");
      }
      console.error(e);
      return fail(res, 500, "api_error", "internal_error", "Something went wrong on our side. Try again in a moment.");
    }
  };
}

/* ---------------- auth ---------------- */
async function authenticate(req, res, scope) {
  const h = req.headers.authorization || "";
  const secret = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!secret) return fail(res, 401, "authentication_error", "missing_api_key", "No API key provided. Send it as 'Authorization: Bearer <key>'.");
  if (!validSecretShape(secret)) return fail(res, 401, "authentication_error", "invalid_api_key", "The API key is malformed. Check for missing or extra characters.");
  const key = await getJSON("key:" + sha256(secret));
  if (!key || key.revoked) return fail(res, 401, "authentication_error", "key_not_found", "This key doesn't exist or has been revoked.");
  if (key.retires && Date.now() > key.retires) return fail(res, 401, "authentication_error", "key_rotated", "This secret was replaced by a rotation. Use the new one.");
  if (key.expires && Date.now() > key.expires) return fail(res, 401, "authentication_error", "key_expired", `This key expired on ${new Date(key.expires).toISOString().slice(0, 10)}. Create a new one.`);
  if (key.env === "live") return fail(res, 403, "permission_error", "live_mode_unavailable", "Live keys switch on in Q1 2027. Use a test key for now.");
  if (scope && !key.scopes.includes(scope)) return fail(res, 403, "permission_error", "insufficient_scope", `This key is missing the '${scope}' permission.`);

  const minute = Math.floor(Date.now() / 60000);
  const rl = "rl:" + key.id + ":" + minute;
  const used = await redis("INCR", rl);
  if (used === 1) await redis("EXPIRE", rl, 70);
  res.setHeader("RateLimit-Limit", String(LIMITS.perMinute));
  res.setHeader("RateLimit-Remaining", String(Math.max(0, LIMITS.perMinute - used)));
  res.setHeader("RateLimit-Reset", String(60 - Math.floor((Date.now() / 1000) % 60)));
  if (used > LIMITS.perMinute) return fail(res, 429, "rate_limit_error", "rate_limited", `Too many requests. Each key gets ${LIMITS.perMinute} per minute.`);
  return key;
}

/* ---------------- agents & the lattice ---------------- */
const NAME_RE = /^[a-z0-9][a-z0-9_-]{1,39}$/i;
const agentKey = (keyId, name) => `agent:${keyId}:${name.toLowerCase()}`;
const nodesKey = (agentId) => `nodes:${agentId}`;

function sealNode(prev, index, kind, payload) {
  const node = {
    id: "n_" + index,
    index,
    kind,
    ...payload,
    parent: prev ? prev.hash : "0".repeat(64),
    created: new Date().toISOString(),
  };
  node.hash = sha256(JSON.stringify([node.index, node.kind, node.body, node.weight ?? null, node.parent, node.created]));
  return node;
}
async function appendNode(agent, kind, payload) {
  const count = await redis("LLEN", nodesKey(agent.id));
  if (count >= LIMITS.nodesPerAgent) { const e = new Error("lattice_full"); e.code = "lattice_full"; throw e; }
  const prev = count ? JSON.parse((await redis("LRANGE", nodesKey(agent.id), -1, -1))[0]) : null;
  const node = sealNode(prev, count, kind, payload);
  await redis("RPUSH", nodesKey(agent.id), JSON.stringify(node));
  agent.nodes = count + 1;
  agent.head = node.hash;
  await setJSON(agent._key, stripPrivate(agent, true));
  return node;
}
// Walks the chain from the origin: every parent must match the previous hash,
// and every hash must match its own contents.
// A redacted node has lost its text, so its own hash can't be recomputed. Its
// parent link is still checked, and the next node's hash covers its hash, so it
// can't be swapped out. The last node is never redacted: a redaction note follows.
function checkChain(nodes) {
  let parent = "0".repeat(64), redacted = 0;
  for (const n of nodes) {
    if (n.parent !== parent) return { valid: false, broken_at: n.id, reason: "parent_mismatch", redacted };
    if (n.redacted) redacted++;
    else if (n.hash !== sha256(JSON.stringify([n.index, n.kind, n.body, n.weight ?? null, n.parent, n.created]))) return { valid: false, broken_at: n.id, reason: "hash_mismatch", redacted };
    parent = n.hash;
  }
  const last = nodes[nodes.length - 1];
  if (last && last.redacted) return { valid: false, broken_at: last.id, reason: "redacted_head", redacted };
  return { valid: true, broken_at: null, reason: null, redacted };
}
async function allNodes(agent) {
  return (await redis("LRANGE", nodesKey(agent.id), 0, -1)).map((s) => JSON.parse(s));
}
function stripPrivate(agent, keepKey) {
  const { _key, ...rest } = agent;
  return keepKey ? rest : rest;
}
async function loadAgent(res, key, name) {
  if (!NAME_RE.test(name || "")) return fail(res, 404, "invalid_request_error", "agent_not_found", "No agent with that name.");
  const k = agentKey(key.id, name);
  const agent = await getJSON(k);
  if (!agent) return fail(res, 404, "invalid_request_error", "agent_not_found", `No agent called '${name}' for this key. Create it with POST /api/v1/agents.`);
  agent._key = k;
  return agent;
}

/* ---------------- text helpers ---------------- */
const STOP = new Set("a an the and or but if then of to in on at by for with from as is are was were be been being it its this that these those i me my you your we our they them their he she his her what which who whom when where why how do does did done have has had not no yes so than too very can could should would will just about into over under again also there here all any some more most other such only own same few each both up down out off".split(" "));
function tokens(text) {
  return String(text || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
}
const stem = (w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/u, "") : w);

const MEMORY_KINDS = ["observation", "fact", "preference", "note"];
// Scores memory nodes against a query: stemmed term overlap, rarer terms count more,
// then nudged by the weight the memory was sealed with.
function rank(nodes, query) {
  const pool = nodes.filter((n) => !n.redacted && (n.kind === "origin" || MEMORY_KINDS.includes(n.kind)));
  const q = [...new Set(tokens(query).map(stem))];
  if (!q.length || !pool.length) return [];
  const docs = pool.map((n) => new Set(tokens(n.body).map(stem)));
  const df = (t) => docs.reduce((c, d) => c + (d.has(t) ? 1 : 0), 0);
  // words the agent has never seen ("how long", "take") shouldn't drag a good match down,
  // but a question where most words are unknown should still count for less
  const known = q.filter((t) => df(t) > 0);
  if (!known.length) return [];
  const idf = Object.fromEntries(known.map((t) => [t, Math.log(1 + pool.length / df(t)) + 0.2]));
  const maxScore = known.reduce((s, t) => s + idf[t], 0);
  const coverage = Math.sqrt(known.length / q.length);
  return pool
    .map((n, i) => {
      const hit = known.filter((t) => docs[i].has(t));
      const base = (hit.reduce((s, t) => s + idf[t], 0) / maxScore) * coverage;
      const w = typeof n.weight === "number" ? n.weight : 0.5;
      return { node: n, matched: hit, score: Math.round(base * (0.75 + 0.25 * w) * 1000) / 1000 };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || b.node.index - a.node.index);
}

module.exports = {
  MEMORY_KINDS, rank,
  LIMITS, redis, getJSON, setJSON, storageReady, rand, sha256, newSecret, validSecretShape,
  route, send, fail, authenticate, NAME_RE, agentKey, nodesKey, sealNode, appendNode, allNodes, checkChain,
  stripPrivate, loadAgent, tokens, stem,
};
