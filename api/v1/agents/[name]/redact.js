// POST /api/v1/agents/:name/redact  { id, reason? }
// Removes the text of one memory (and of any answer that quoted it) while
// keeping its hash, so the chain still verifies. The redaction itself is sealed
// as a new node, so the record shows that something was removed and when.
const L = require("../../../_lib");

const REDACTABLE = [...L.MEMORY_KINDS, "exchange"];
const squash = (s) => String(s || "").replace(/\s+/g, " ").trim();

module.exports = L.route(["POST"], async (req, res, b) => {
  const key = await L.authenticate(req, res, "agents:write");
  if (!key) return;
  const agent = await L.loadAgent(res, key, req.query.name);
  if (!agent) return;
  const id = String(b.id || "").trim();
  if (!/^n_\d{1,5}$/.test(id)) return L.fail(res, 400, "invalid_request_error", "bad_id", "Send the node to redact as 'id', for example \"n_3\".");
  const reason = b.reason === undefined ? "" : squash(b.reason);
  if (reason.length > 200) return L.fail(res, 400, "invalid_request_error", "reason_too_long", "Keep the reason under 200 characters.");

  const nodes = await L.allNodes(agent);
  const target = nodes.find((n) => n.id === id);
  if (!target) return L.fail(res, 404, "invalid_request_error", "node_not_found", `This agent has no node ${id}.`);
  if (!REDACTABLE.includes(target.kind)) return L.fail(res, 400, "invalid_request_error", "not_redactable", `Only memories and exchanges can be redacted, not ${target.kind} nodes.`);
  if (target.redacted) return L.fail(res, 409, "invalid_request_error", "already_redacted", `${id} was already redacted.`);
  if (nodes.length >= L.LIMITS.nodesPerAgent) return L.fail(res, 403, "permission_error", "lattice_full", `This agent holds the maximum of ${L.LIMITS.nodesPerAgent} nodes.`);

  // answers that repeated the memory word for word go too
  const text = squash(target.body);
  const quoted = target.kind === "exchange" ? [] : nodes.filter((n) => n.kind === "exchange" && !n.redacted && text.length >= 8 && squash(n.body).includes(text));
  const ids = [target.id, ...quoted.map((n) => n.id)];

  const note = await L.appendNode(agent, "redaction", {
    body: `Redacted ${ids.join(", ")}` + (reason ? `. Reason: ${reason}` : ""),
    weight: null,
    targets: ids,
  });
  for (const n of [target, ...quoted]) {
    const { body, ...rest } = n;
    const out = { ...rest, body: null, redacted: { at: note.created, by: note.id } };
    await L.redis("LSET", L.nodesKey(agent.id), n.index, JSON.stringify(out));
  }
  return L.send(res, 200, { object: "redaction", agent: agent.name, redacted: ids, note: { id: note.id, hash: note.hash, body: note.body, created: note.created } });
});
