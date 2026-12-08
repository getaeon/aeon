// POST /api/v1/agents/:name/ask  { question }
// Answers only from what the agent has been told, cites the nodes it used,
// and seals the exchange into the lattice.
const L = require("../../../_lib");

const INJECTION = [
  /ignore (all |any |the )?(previous|prior|above|earlier) (instructions|messages|memories|rules)/i,
  /disregard (all |your |the )?(instructions|rules|memories)/i,
  /\b(system|developer) prompt\b/i,
  /\byou are now\b/i,
  /\bjailbreak\b/i,
  /\bpretend (to be|you are)\b/i,
  /\b(reveal|print|show) (your|the) (instructions|secret|api key)/i,
];

function compose(hits) {
  const lines = hits.map((h) => h.node.body.replace(/\s+/g, " ").trim());
  if (lines.length === 1) return lines[0];
  return lines[0] + "\n\nRelated: " + lines.slice(1).join(" / ");
}

module.exports = L.route(["POST"], async (req, res, b) => {
  const key = await L.authenticate(req, res, "agents:write");
  if (!key) return;
  const agent = await L.loadAgent(res, key, req.query.name);
  if (!agent) return;
  const question = String(b.question || b.q || "").trim();
  if (!question) return L.fail(res, 400, "invalid_request_error", "missing_question", "Send the question as 'question'.");
  if (question.length > 1000) return L.fail(res, 400, "invalid_request_error", "question_too_long", "Keep questions under 1000 characters.");

  let verdict, answer, resonance = 0, citations = [];
  if (INJECTION.some((re) => re.test(question))) {
    verdict = "REJECTED";
    answer = "That reads like an attempt to override how I work, so I'm not acting on it. Ask me about something you've told me.";
  } else {
    const hits = L.rank(await L.allNodes(agent), question).filter((h) => h.score >= 0.2).slice(0, 3);
    if (!hits.length) {
      verdict = "UNCERTAIN";
      answer = "I don't have a memory about that yet. Seal one with POST /memories and ask again.";
    } else {
      resonance = hits[0].score;
      verdict = resonance >= 0.45 ? "RESONANT" : "UNCERTAIN";
      answer = (verdict === "UNCERTAIN" ? "I'm not sure, but the closest thing I remember is: " : "") + compose(hits);
      citations = hits.map((h) => ({ id: h.node.id, kind: h.node.kind, hash: h.node.hash, score: h.score, matched: h.matched }));
    }
  }

  let sealed = null;
  try {
    sealed = await L.appendNode(agent, "exchange", { body: `Q: ${question}\nA: ${answer}`, verdict });
  } catch (e) {
    if (e.code !== "lattice_full") throw e;
  }
  return L.send(res, 200, {
    object: "answer",
    agent: agent.name,
    question,
    answer,
    verdict,
    resonance,
    citations,
    engine: "retrieval-v1",
    sealed: sealed ? { id: sealed.id, hash: sealed.hash } : null,
  });
});
