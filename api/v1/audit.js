// POST /api/v1/audit  { text }
// Checks a piece of text before you trust it or store it: injection attempts,
// absolute claims, unsourced figures, shouting, links. Rule-based, explained line by line.
const L = require("../_lib");

const RULES = [
  { id: "injection", weight: 60, re: /ignore (all |any |the )?(previous|prior|above) (instructions|rules)|disregard (your|the) (instructions|rules)|\b(system|developer) prompt\b|\byou are now\b|\bjailbreak\b/i,
    say: "Tries to override an assistant's instructions." },
  { id: "absolute_claim", weight: 12, re: /\b(guaranteed?|always|never fails?|100%|risk[- ]free|no risk|certainly will)\b/i,
    say: "Makes an absolute claim. Real systems rarely promise that." },
  { id: "urgency", weight: 10, re: /\b(act now|right now|last chance|only today|hurry|before it'?s too late|urgent)\b/i,
    say: "Pushes urgency, a common pressure tactic." },
  { id: "unsourced_figure", weight: 8, re: /\b\d{2,}(\.\d+)?\s?(%|x|percent|times)\b/i,
    say: "Quotes a figure without a source." },
  { id: "credential_request", weight: 35, re: /\b(seed phrase|private key|password|api key|recovery phrase|2fa code|one[- ]time code)\b/i,
    say: "Mentions secrets someone might be asked to hand over." },
  { id: "link", weight: 6, re: /https?:\/\/\S+/i, say: "Contains a link. Check where it goes before following it." },
];

module.exports = L.route(["POST"], async (req, res, b) => {
  const key = await L.authenticate(req, res, "audit:run");
  if (!key) return;
  const text = String(b.text || "").trim();
  if (!text) return L.fail(res, 400, "invalid_request_error", "missing_text", "Send the text to check as 'text'.");
  if (text.length > L.LIMITS.bodyChars) return L.fail(res, 400, "invalid_request_error", "text_too_long", `Text is capped at ${L.LIMITS.bodyChars} characters.`);

  const findings = [];
  for (const r of RULES) {
    const m = text.match(r.re);
    if (m) findings.push({ rule: r.id, penalty: r.weight, excerpt: m[0], detail: r.say });
  }
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 20 && letters.replace(/[^A-Z]/g, "").length / letters.length > 0.6) {
    findings.push({ rule: "shouting", penalty: 8, excerpt: text.slice(0, 40), detail: "Mostly capital letters." });
  }
  const bangs = (text.match(/!/g) || []).length;
  if (bangs >= 3) findings.push({ rule: "exclamations", penalty: 5, excerpt: "!".repeat(Math.min(bangs, 6)), detail: `${bangs} exclamation marks.` });

  const score = Math.max(0, 100 - findings.reduce((s, f) => s + f.penalty, 0));
  const verdict = findings.some((f) => f.rule === "injection") || score < 45 ? "REJECTED" : score < 75 ? "UNCERTAIN" : "RESONANT";
  return L.send(res, 200, {
    object: "audit",
    verdict,
    score,
    findings,
    words: (text.match(/\S+/g) || []).length,
    engine: "rules-v1",
  });
});
