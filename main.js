// AEON — scene builder, chalk animation conductor & UI interactions
// Shared by index.html and docs.html; every block checks its elements exist.
const NS = "http://www.w3.org/2000/svg";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rand = (a, b) => a + Math.random() * (b - a);

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}
function useSym(id, x, y, w, h, parent, attrs = {}) {
  return el("use", { href: `#${id}`, x, y, width: w, height: h, ...attrs }, parent);
}

/* =====================================================================
   SCENE
   ===================================================================== */
const CX = 450, CY = 370, RX = 250, RY = 88;
const ellipsePath = `M${CX - RX},${CY} a${RX},${RY} 0 1,0 ${RX * 2},0 a${RX},${RY} 0 1,0 ${-RX * 2},0`;

function helixPaths(len, amp, waves) {
  let a = "", b = "";
  for (let s = 0; s <= 120; s++) {
    const t = s / 120, y = t * len, ph = t * waves * Math.PI * 2;
    a += `${s ? "L" : "M"}${(Math.sin(ph) * amp).toFixed(1)},${y.toFixed(1)}`;
    b += `${s ? "L" : "M"}${(Math.sin(ph + Math.PI) * amp).toFixed(1)},${y.toFixed(1)}`;
  }
  return [a, b];
}
function buildHelix(g, len, amp, waves, rungs, stagger = 0) {
  const [a, b] = helixPaths(len, amp, waves);
  el("path", { d: a, class: "strand", pathLength: 100 }, g);
  el("path", { d: b, class: "strand", pathLength: 100, style: "stroke-opacity:.6" }, g);
  for (let i = 1; i < rungs; i++) {
    const t = i / rungs, y = t * len, x = Math.sin(t * waves * Math.PI * 2) * amp;
    el("path", { d: `M${-x},${y}L${x},${y}`, class: "rung", style: `--rd:${(stagger + t * 6).toFixed(2)}s` }, g);
  }
}

if ($("#rings")) {
  // rings + electrons
  [0, 36, 72, 108, 144].forEach((a, i) => {
    const ring = el("g", { transform: `rotate(${a} ${CX} ${CY})` }, $("#rings"));
    el("path", { d: ellipsePath, class: "ring-glow" }, ring);
    el("path", { d: ellipsePath, class: "ring-tube", "data-draw": "" }, ring);
    el("path", { d: ellipsePath, class: "ring-core" }, ring);
    const e = el("circle", { r: i % 2 ? 6 : 7.5, class: "electron" + (i === 2 ? " amber" : "") }, ring);
    el("animateMotion", {
      dur: `${(7 + i * 1.7).toFixed(1)}s`, repeatCount: "indefinite", path: ellipsePath,
      begin: `-${(i * 2.3).toFixed(1)}s`, keyPoints: i % 2 ? "1;0" : "0;1", keyTimes: "0;1", calcMode: "linear",
    }, e);
  });
  // dial
  const dial = $("#dial");
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    el("text", { x: (Math.cos(a) * 26).toFixed(1), y: (Math.sin(a) * 26).toFixed(1) }, dial).textContent = i * 7;
  }
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, r1 = i % 5 ? 33 : 31;
    el("line", { x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, x2: Math.cos(a) * 35, y2: Math.sin(a) * 35, stroke: "currentColor", "stroke-opacity": ".55" }, dial);
  }
  // chains
  [["#chainTop", 110], ["#chainBottom", 640]].forEach(([sel, y], r) => {
    const g = $(sel);
    el("line", { x1: 150, y1: y, x2: 750, y2: y, class: "link" }, g);
    for (let i = 0; i < 9; i++) useSym("cube", 150 + i * 75 - 15, y - 16, 30, 32, g, { style: `--cd:${(r ? 8 - i : i) * 0.35}s` });
  });
  // side helixes + ticks
  const L = $("#helixLeft"); L.setAttribute("transform", "translate(90 160)"); buildHelix(L, 430, 16, 5.5, 34);
  const R = $("#helixRight"); R.setAttribute("transform", "translate(900 300) rotate(90)"); R.style.color = "#ff8a3d"; buildHelix(R, 150, 12, 2.5, 14, 2);
  for (let i = 0; i < 12; i++) el("path", { d: `M840,${190 + i * 30}h${i % 3 ? 14 : 24}` }, $("#ticks"));
}

if ($("#ambient")) {
  const svg = $("#ambient"), W = 1440, H = 900;
  for (let i = 0; i < 170; i++) {
    const big = Math.random() < 0.08;
    el("circle", {
      cx: rand(0, W).toFixed(0), cy: rand(0, H).toFixed(0), r: big ? rand(1.6, 2.6).toFixed(1) : rand(0.4, 1.1).toFixed(1),
      fill: Math.random() < 0.12 ? "#ff8a3d" : Math.random() < 0.28 ? "#6fd6c4" : "currentColor",
      class: "star", style: `--tw:${rand(1.8, 5).toFixed(1)}s;--td:-${rand(0, 5).toFixed(1)}s;`,
    }, svg);
  }
  [[160, 780], [1360, 520], [820, 140], [240, 330], [1190, 820]].forEach(([x, y], i) =>
    useSym("sparkle", x - 14, y - 14, 28, 28, svg, { class: "star", style: `opacity:.5;--tw:${2 + i}s` }));
  [["spiral", 300, 120, 50], ["spiral", 1260, 180, 70], ["spiral", 120, 520, 40], ["spiral", 1080, 600, 60], ["spiral", 640, 820, 40],
    ["mini-atom", 1320, 380, 36], ["mini-atom", 90, 120, 26], ["mini-atom", 980, 860, 32], ["mini-atom", 520, 60, 22]].forEach(([id, x, y, s], i) => {
    const g = el("g", { class: id === "spiral" ? "spin" : "drift", style: `--sd:${30 + i * 6}s;--dd:${6 + i}s;color:${["#6fd6c4", "#efe6d2", "#ff8a3d"][i % 3]};opacity:.35` }, svg);
    useSym(id, x - s / 2, y - s / 2, s, s, g);
  });
  [[1300, 640, -30], [40, 720, 70], [700, 760, -60], [1180, 60, 20]].forEach(([x, y, r], i) => {
    const wrap = el("g", { transform: `translate(${x} ${y}) rotate(${r})`, style: "opacity:.28" }, svg);
    const g = el("g", { class: "drift helix-amb", style: `--dd:${8 + i * 2}s` }, wrap);
    const [a, b] = helixPaths(130, 9, 2.5);
    el("path", { d: a, "stroke-width": 1.4 }, g); el("path", { d: b, "stroke-width": 1.4 }, g);
    for (let k = 1; k < 12; k++) { const t = k / 12, yy = t * 130, xx = Math.sin(t * 5 * Math.PI) * 9; el("path", { d: `M${-xx},${yy}L${xx},${yy}`, "stroke-width": .8 }, g); }
  });
  [[-160, 620, 1290, 120], [1500, 700, 200, -120], [-120, 150, 900, 980], [1560, 300, -100, 900],
    [200, 1000, 1200, -100], [-200, 420, 1600, 380], [700, -120, 300, 1000], [1600, 860, 400, -140]].forEach(([x0, y0, x1, y1], i) => {
    const g = el("g", { class: "traveler", style: `--x0:${x0}px;--y0:${y0}px;--x1:${x1}px;--y1:${y1}px;--tv:${34 + i * 5}s;--tvd:-${i * 6}s;--to:${i % 2 ? .35 : .55};color:${i % 3 ? "#efe6d2" : "#6fd6c4"}` }, svg);
    const n = 3 + (i % 3), len = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / len * 26, dy = (y1 - y0) / len * 26;
    el("line", { x1: 0, y1: 0, x2: dx * (n - 1), y2: dy * (n - 1), stroke: "currentColor", "stroke-dasharray": "2 4", "stroke-opacity": ".5" }, g);
    for (let k = 0; k < n; k++) useSym("cube", dx * k - 10, dy * k - 11, 20, 22, g);
  });
}

$$(".rule-scope").forEach((r, idx) => {
  let d = "";
  for (let x = 0; x <= 1200; x += 4) d += `${x ? "L" : "M"}${x},${(12 + Math.sin(x / 22 + idx) * 6 * (0.6 + 0.4 * Math.sin(x / 180))).toFixed(2)}`;
  $(".scope-base", r).setAttribute("d", d);
  const hot = $(".scope-hot", r); hot.setAttribute("d", d); hot.setAttribute("pathLength", "1470");
});

/* =====================================================================
   CHALK CONDUCTOR (text materialize + line drawing)
   ===================================================================== */
function prepareChalk(svg) {
  let clock = 0;
  $$("[data-draw], [data-write]", svg).forEach((n) => {
    if (n.hasAttribute("data-draw") && typeof n.getTotalLength === "function") {
      let len = 0;
      try { len = n.getTotalLength(); } catch { len = 0; }
      n.style.setProperty("--len", `${Math.ceil(len) + 2}`);
      n.style.setProperty("--delay", `${clock.toFixed(2)}s`);
      clock += Math.min(0.3, Math.max(0.06, len / 1600));
    } else {
      n.style.setProperty("--delay", `${clock.toFixed(2)}s`);
      clock += 0.09;
    }
  });
}
const MAT_TARGETS = [
  ".brand-name", ".kicker", ".masthead-sub", ".hero-body", ".sec-head h2", ".eyebrow",
  ".board-note", ".card-plate", ".card h3", ".card p", ".panel h3", ".panel p",
  ".about-stamp", ".about h2", ".about-lede", ".the-end", ".end-sub",
];
function wrapTextNodes(node, mode, counter) {
  [...node.childNodes].forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      const parts = mode === "chars" ? child.textContent.split("") : child.textContent.split(/(\s+)/);
      const frag = document.createDocumentFragment();
      parts.forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        const s = document.createElement("span");
        s.className = "w"; s.style.setProperty("--wi", counter.i++); s.textContent = part;
        frag.appendChild(s);
      });
      child.replaceWith(frag);
    } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== "BR" && child.tagName !== "svg") {
      wrapTextNodes(child, mode, counter);
    }
  });
}
function splitForChalk(n, mode) {
  const counter = { i: 0 };
  wrapTextNodes(n, mode, counter);
  if (!counter.i) return;
  n.style.setProperty("--step", `${Math.round(Math.max(28, Math.min(mode === "chars" ? 90 : 85, 1500 / counter.i)))}ms`);
  n.classList.add("txt-mat");
  if (mode === "chars") n.classList.add("txt-mat--chars");
}
const isDocs = document.body.classList.contains("docs-page");
if (!reducedMotion) {
  document.documentElement.classList.add("js-anim");
  $$("svg.chalk-anim").forEach(prepareChalk);
  if (!isDocs) {
    $$(MAT_TARGETS.join(",")).filter((n) => !n.closest(".modal, .site-header .site-nav")).forEach((n) => splitForChalk(n, "words"));
    const mast = $(".masthead");
    if (mast) { mast.setAttribute("aria-label", mast.textContent.trim()); splitForChalk(mast, "chars"); }
  }
} else {
  $$("animateMotion").forEach((n) => n.remove());
}

const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add("on"); observer.unobserve(entry.target); }
}, { threshold: 0.08, rootMargin: "0px 0px -4% 0px" });
$$("svg.chalk-anim, .reveal, .txt-mat").forEach((n) => (reducedMotion ? n.classList.add("on") : observer.observe(n)));
setTimeout(() => { if (!document.querySelector(".on")) $$("svg.chalk-anim, .reveal, .txt-mat").forEach((n) => n.classList.add("on")); }, 2500);
function revealVisible() {
  const vh = window.innerHeight || 800;
  $$("svg.chalk-anim:not(.on), .reveal:not(.on), .txt-mat:not(.on)").forEach((n) => {
    const r = n.getBoundingClientRect();
    if (r.top < vh * 0.96 && r.bottom > 0 && r.height > 0) n.classList.add("on");
  });
}

/* =====================================================================
   COUNTERS
   ===================================================================== */
const counterIO = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    const b = e.target, end = +b.dataset.count, suf = b.dataset.suffix || "", t0 = performance.now(), dur = 1800;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur), v = Math.round(end * (1 - Math.pow(1 - p, 4)));
      b.textContent = v + suf;
      if (p < 1) requestAnimationFrame(step);
    };
    reducedMotion ? (b.textContent = end + suf) : requestAnimationFrame(step);
    counterIO.unobserve(b);
  });
}, { threshold: 0.6 });
$$("[data-count]").forEach((b) => counterIO.observe(b));

/* =====================================================================
   TOAST + CLIPBOARD
   ===================================================================== */
const toastEl = $(".toast");
let toastT;
function toast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add("is-on");
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove("is-on"), 2200);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove(); return ok;
  }
}
function selectNode(n) { const r = document.createRange(); r.selectNodeContents(n); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-copy]");
  if (btn) {
    const src = $(btn.dataset.copy);
    if (!src) return;
    if (await copyText(src.textContent.trim())) toast("Contract address copied");
    else { selectNode(src); toast("Address selected. Press Ctrl+C to copy."); }
    return;
  }
  const cc = e.target.closest(".code-copy");
  if (cc) {
    const pre = cc.parentElement.querySelector("pre");
    if (await copyText(pre.innerText)) toast("Code copied to clipboard");
    else { selectNode(pre); toast("Code selected. Press Ctrl+C to copy."); }
  }
});

/* =====================================================================
   MODALS
   ===================================================================== */
let lastFocus = null;
function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  lastFocus = document.activeElement;
  closeNav();
  m.hidden = false;
  m.classList.remove("is-closing");
  document.body.classList.add("modal-open");
  setTimeout(() => (m.querySelector(".modal-x") || m.querySelector("button"))?.focus(), 50);
}
function closeModal(m) {
  if (!m || m.hidden) return;
  m.classList.add("is-closing");
  setTimeout(() => {
    m.hidden = true; m.classList.remove("is-closing");
    if (!$(".modal:not([hidden])")) document.body.classList.remove("modal-open");
    lastFocus?.focus?.();
  }, 330);
}
document.addEventListener("click", (e) => {
  const opener = e.target.closest("[data-open]");
  if (opener) { e.preventDefault(); openModal(opener.dataset.open); return; }
  const closer = e.target.closest("[data-close]");
  if (closer) closeModal(closer.closest(".modal"));
});
document.addEventListener("keydown", (e) => {
  const open = $(".modal:not([hidden])");
  if (e.key === "Escape") { if (open) closeModal(open); closeNav(); document.body.classList.remove("docs-open"); }
  if (e.key === "Tab" && open) { // focus trap
    const f = $$("a[href], button, input, select, textarea", open).filter((n) => !n.disabled && n.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});

/* ---------- session modal content ---------- */
const SESSIONS = {
  s1: { meta: "Session № 001 · 01/11/2026 · 48 min", title: "Opening Broadcast",
    summary: "The founding lecture: why intelligence without time is brittle, and how a lattice of sealed moments gives an agent the extra dimensions it needs to judge relevance.",
    chapters: [["00:00", "Why models forget"], ["07:40", "Time as a primitive"], ["18:15", "Anatomy of a Moment Node"], ["31:02", "Relevance from history"], ["42:30", "Q&A"]],
    points: ["Context windows are not memory", "Ordering creates meaning", "Identity emerges from an unbroken record"] },
  s2: { meta: "Session № 002 · 01/18/2026 · 36 min", title: "Waveform Logic Grid",
    summary: "A walk through the grid that routes perception into reasoning, and why parallel waveforms beat a single linear pipeline for messy, real-world input.",
    chapters: [["00:00", "Recap of the lattice"], ["05:20", "From signals to waveforms"], ["14:48", "Fusing perceptors"], ["26:10", "Failure modes"], ["32:00", "Q&A"]],
    points: ["Perception is many small sensors", "Reasoners subscribe to waveforms", "Fusion happens per task, not globally"] },
  s3: { meta: "Session № 003 · 03/08/2026 · 41 min", title: "Weighted Recollection",
    summary: "How staking $AEON on remembered events changes their salience, producing stable behavioural instincts without retraining the underlying model.",
    chapters: [["00:00", "What salience means"], ["09:30", "Weights on nodes"], ["20:05", "Behavioural priors"], ["30:45", "Governance and abuse resistance"], ["37:10", "Q&A"]],
    points: ["Weights shape recall, not facts", "Priors become instincts", "Charter limits what weight can change"] },
  s4: { meta: "Session № 004 · 06/21/2026 · 57 min", title: "Vesper Solves the Puzzle Set",
    summary: "A live attempt at an abstract-reasoning puzzle that default systems failed. Vesper uses its own lattice as a self-model, branching futures and committing only the strongest path.",
    chapters: [["00:00", "The puzzle"], ["08:12", "Why default systems fail"], ["19:40", "Branching the lattice"], ["38:25", "Resonance scoring live"], ["50:00", "Generalising the method"]],
    points: ["Self-models make search tractable", "PoR prunes weak branches early", "The winning path is sealed for reuse"] },
};
const SESSION_ORDER = Object.keys(SESSIONS);
let currentSession = null;
function showSession(id) {
  const s = SESSIONS[id];
  if (!s) return;
  currentSession = id;
  $("#ses-meta").textContent = s.meta;
  $("#ses-title").textContent = s.title;
  $("#ses-summary").textContent = s.summary;
  $("#ses-chapters").innerHTML = s.chapters.map(([t, c]) => `<li><span>${t}</span>${c}</li>`).join("");
  $("#ses-points").innerHTML = s.points.map((p) => `<li><svg><use href="#i-check"/></svg>${p}</li>`).join("");
  const box = $("#modal-session .modal-box");
  if (box) box.scrollTop = 0;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-session]");
  if (!b) return;
  showSession(b.dataset.session);
  openModal("modal-session");
});
$("#ses-next")?.addEventListener("click", () => {
  const i = SESSION_ORDER.indexOf(currentSession);
  showSession(SESSION_ORDER[(i + 1) % SESSION_ORDER.length]);
});

/* =====================================================================
   TABS
   ===================================================================== */
$$("[data-tabs]").forEach((wrap) => {
  const tabs = $$('[role="tab"]', wrap);
  const select = (t, focus) => {
    tabs.forEach((x) => {
      const on = x === t;
      x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
    });
    if (focus) t.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") select(tabs[(i + 1) % tabs.length], true);
      if (e.key === "ArrowLeft") select(tabs[(i - 1 + tabs.length) % tabs.length], true);
    });
  });
});

/* =====================================================================
   SESSION FILTERS
   ===================================================================== */
$$("[data-filter]").forEach((chip) => chip.addEventListener("click", () => {
  $$("[data-filter]").forEach((c) => c.classList.toggle("is-on", c === chip));
  const f = chip.dataset.filter;
  let shown = 0;
  $$(".cards .card").forEach((card) => {
    const on = f === "all" || card.dataset.cat === f;
    card.classList.toggle("is-out", !on);
    card.classList.remove("is-in");
    if (on) { shown++; void card.offsetWidth; card.classList.add("is-in"); revealCard(card); }
  });
  const empty = $(".empty-note"); if (empty) empty.hidden = shown > 0;
}));
function revealCard(card) { $$(".txt-mat, svg.chalk-anim", card).forEach((n) => n.classList.add("on")); }

/* =====================================================================
   COLLAPSE (blueprint)
   ===================================================================== */
$$("[data-collapse]").forEach((btn) => btn.addEventListener("click", () => {
  const box = $(btn.dataset.collapse);
  const open = !box.classList.contains("is-open");
  box.classList.toggle("is-open", open);
  btn.setAttribute("aria-expanded", open);
  btn.querySelector("span").textContent = open ? "Show less" : "Read the full blueprint";
  if (!open) smoothTo(btn.closest(".dossier").getBoundingClientRect().top + window.scrollY - 100);
}));

/* =====================================================================
   FORMS
   ===================================================================== */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function setMsg(form, text, ok) {
  const m = $(".form-msg", form);
  m.textContent = text; m.className = "form-msg " + (ok ? "ok" : "err");
}
$("#news-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.currentTarget, input = $("#news-email", f), v = input.value.trim();
  input.classList.toggle("is-invalid", !EMAIL_RE.test(v));
  if (!EMAIL_RE.test(v)) return setMsg(f, "Please enter a valid email address.", false);
  const list = JSON.parse(localStorage.getItem("nk-subscribers") || "[]");
  if (list.includes(v)) return setMsg(f, "That address is already subscribed.", true);
  list.push(v); localStorage.setItem("nk-subscribers", JSON.stringify(list));
  f.reset(); setMsg(f, "You're in. The next issue goes out on the first Tuesday of the month.", true); toast("Subscribed");
});
$("#contact-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.currentTarget, name = f.name.value.trim(), email = f.email.value.trim(), msg = f.message.value.trim(), topic = f.topic.value;
  const bad = { name: !name, email: !EMAIL_RE.test(email), message: msg.length < 10 };
  Object.entries(bad).forEach(([k, v]) => f[k].classList.toggle("is-invalid", v));
  if (bad.name || bad.email || bad.message) return setMsg(f, "Please fill in your name, a valid email and a message of at least 10 characters.", false);
  const body = `${msg}\n\n— ${name} <${email}>`;
  window.location.href = `mailto:hello@getaeon.dev?subject=${encodeURIComponent("[" + topic + "] Message from " + name)}&body=${encodeURIComponent(body)}`;
  setMsg(f, "Opening your email app with the message ready to send…", true);
});
$$("input, textarea").forEach((i) => i.addEventListener("input", () => i.classList.remove("is-invalid")));

/* =====================================================================
   NAVIGATION: mobile menu, docs drawer, scrollspy
   ===================================================================== */
const header = $(".site-header");
function closeNav() { document.body.classList.remove("nav-open"); $(".nav-toggle:not(.docs-toggle)")?.setAttribute("aria-expanded", "false"); }
$(".nav-toggle:not(.docs-toggle)")?.addEventListener("click", (e) => {
  const open = !document.body.classList.contains("nav-open");
  document.body.classList.toggle("nav-open", open);
  e.currentTarget.setAttribute("aria-expanded", open);
});
$(".docs-toggle")?.addEventListener("click", (e) => {
  const open = !document.body.classList.contains("docs-open");
  document.body.classList.toggle("docs-open", open);
  e.currentTarget.setAttribute("aria-expanded", open);
});
$$(".site-nav a").forEach((a) => a.addEventListener("click", closeNav));
$$(".docs-side nav a").forEach((a) => a.addEventListener("click", () => document.body.classList.remove("docs-open")));

const spyLinks = $$("[data-spy]");
const docLinks = $$(".docs-side nav a");
function scrollspy() {
  const y = window.innerHeight * 0.35;
  if (spyLinks.length) {
    let cur = null;
    spyLinks.forEach((a) => { const s = document.getElementById(a.dataset.spy); if (s && s.getBoundingClientRect().top < y) cur = a; });
    spyLinks.forEach((a) => a.classList.toggle("is-active", a === cur));
  }
  if (docLinks.length) {
    let cur = docLinks[0];
    docLinks.forEach((a) => { const s = $(a.getAttribute("href")); if (s && s.getBoundingClientRect().top < y) cur = a; });
    docLinks.forEach((a) => a.classList.toggle("is-active", a === cur));
  }
}

/* ---------- docs search ---------- */
const search = $("#doc-search");
if (search) {
  const sectionText = (a) => {
    const h = $(a.getAttribute("href")); let t = h ? h.textContent : ""; let n = h?.nextElementSibling;
    while (n && n.tagName !== "H2") { t += " " + n.textContent; n = n.nextElementSibling; }
    return (a.textContent + " " + t).toLowerCase();
  };
  const index = docLinks.map((a) => [a, sectionText(a)]);
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    let any = 0;
    index.forEach(([a, t]) => { const on = !q || t.includes(q); a.hidden = !on; any += on; });
    $$(".side-group").forEach((g) => {
      let n = g.nextElementSibling, vis = false;
      while (n && !n.classList.contains("side-group")) { if (!n.hidden) vis = true; n = n.nextElementSibling; }
      g.hidden = !vis;
    });
    $(".side-empty").hidden = any > 0;
  });
  search.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { const first = docLinks.find((a) => !a.hidden); if (first) { first.click(); search.blur(); } }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); search.focus(); }
  });
}

/* =====================================================================
   SMOOTH SCROLL (inertia) + PARALLAX + HEADER STATES
   ===================================================================== */
const amb = $(".ambient-field svg"), wash = $(".wash"), stage = $(".hero-stage");
const progress = $(".scroll-progress span"), toTop = $(".to-top");
const isTouch = matchMedia("(pointer: coarse)").matches;
let target = window.scrollY, current = window.scrollY, rafOn = false, lastY = window.scrollY, dirAcc = 0;
const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;

function paint(y) {
  if (amb) amb.style.transform = `translate3d(0, ${(-y * 0.05).toFixed(2)}px, 0)`;
  if (wash) wash.style.transform = `translate3d(0, ${(-y * 0.02).toFixed(2)}px, 0)`;
  if (stage && y < 1400) stage.style.transform = `translate3d(0, ${(y * 0.18).toFixed(2)}px, 0) scale(${(1 - y * 0.00012).toFixed(4)})`;
  if (progress) progress.style.transform = `scaleX(${(y / Math.max(1, maxScroll())).toFixed(4)})`;
  if (toTop) toTop.classList.toggle("is-on", y > 900);
  if (header) {
    if (!isDocs) header.classList.toggle("is-stuck", y > 40);
    // Hide while reading downward, come back only after a deliberate scroll up.
    // Small jitters (iOS bounce, momentum tail) are ignored so the bar doesn't flicker over the text.
    const narrow = window.innerWidth <= 760;
    if (!isDocs || narrow) {
      const dy = y - lastY;
      if (dy && Math.sign(dy) !== Math.sign(dirAcc)) dirAcc = 0;
      dirAcc += dy;
      const top = narrow ? 80 : 500;
      const busy = document.body.classList.contains("nav-open") || document.body.classList.contains("docs-open");
      if (y < top || busy || dirAcc < -60) header.classList.remove("is-hidden");
      else if (dirAcc > 10) header.classList.add("is-hidden");
    } else header.classList.remove("is-hidden");
  }
  lastY = y;
  scrollspy();
}
function loop() {
  current += (target - current) * 0.085;
  if (Math.abs(target - current) < 0.4) current = target;
  window.scrollTo(0, current);
  paint(current);
  if (current !== target) requestAnimationFrame(loop);
  else { rafOn = false; revealVisible(); }
}
function kick() { if (!rafOn) { rafOn = true; requestAnimationFrame(loop); } }
function smoothTo(y) {
  y = Math.max(0, Math.min(maxScroll(), y));
  if (reducedMotion) { window.scrollTo(0, y); return; }
  if (isTouch) { window.scrollTo({ top: y, behavior: "smooth" }); return; }
  current = window.scrollY; target = y; kick();
}
// can an element under the cursor scroll by itself in this direction?
function innerScroller(node, dy) {
  for (let n = node; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) {
      if ((dy < 0 && n.scrollTop > 0) || (dy > 0 && n.scrollTop + n.clientHeight < n.scrollHeight - 1)) return true;
    }
  }
  return false;
}

if (!reducedMotion && !isTouch) {
  window.addEventListener("wheel", (e) => {
    if (e.ctrlKey || document.body.classList.contains("modal-open") || document.body.classList.contains("nav-open")) return;
    if (innerScroller(e.target, e.deltaY)) return;
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
    if (!rafOn) current = window.scrollY;
    target = Math.max(0, Math.min(maxScroll(), target + delta));
    kick();
  }, { passive: false });
}
window.addEventListener("scroll", () => {
  if (!rafOn) { target = current = window.scrollY; paint(current); }
  clearTimeout(window.__revealT); window.__revealT = setTimeout(revealVisible, 150);
}, { passive: true });
window.addEventListener("resize", () => { target = Math.min(target, maxScroll()); });

// Anchor links without "#" in the address bar.
// Same-page links scroll smoothly; links to another page carry the target
// through sessionStorage, so the URL always stays clean.
const JUMP_KEY = "aeon-jump";
const pageOf = (path) => path.replace(/\/index(\.html)?$/, "/").replace(/\.html$/, "");
function scrollToId(id, instant) {
  if (!id || id === "top") { if (instant) window.scrollTo(0, 0); else smoothTo(0); return true; }
  const t = document.getElementById(id);
  if (!t) return false;
  const offset = (header ? header.offsetHeight : 0) + 24;
  const y = t.getBoundingClientRect().top + window.scrollY - offset;
  if (instant) { window.scrollTo(0, y); target = current = window.scrollY; } else smoothTo(y);
  return true;
}
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href*='#']");
  if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  const url = new URL(a.getAttribute("href"), location.href);
  if (url.origin !== location.origin) return;
  const id = decodeURIComponent(url.hash.slice(1));
  e.preventDefault();
  if (pageOf(url.pathname) === pageOf(location.pathname)) {
    scrollToId(id, false);
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  } else {
    try { sessionStorage.setItem(JUMP_KEY, id); } catch (err) { /* private mode */ }
    location.href = url.pathname + url.search;
  }
});
(() => {
  let id = location.hash ? decodeURIComponent(location.hash.slice(1)) : "";
  try {
    id = id || sessionStorage.getItem(JUMP_KEY) || "";
    sessionStorage.setItem(JUMP_KEY, "");
  } catch (err) { /* ignore */ }
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  if (!id) return;
  const go = () => scrollToId(id, true);
  requestAnimationFrame(go);
  window.addEventListener("load", () => setTimeout(go, 60), { once: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(go, 30));
})();
window.addEventListener("hashchange", () => {
  const id = decodeURIComponent(location.hash.slice(1));
  history.replaceState(null, "", location.pathname + location.search);
  if (id) scrollToId(id, false);
});
$$("[data-top]").forEach((b) => b.addEventListener("click", () => smoothTo(0)));

const yearEl = $("#year"); if (yearEl) yearEl.textContent = new Date().getFullYear();
paint(window.scrollY);

/* ---------- upcoming session: local time + .ics ---------- */
(() => {
  const box = $("#upcoming"); if (!box) return;
  const t = $("#up-time");
  const start = new Date(t.getAttribute("datetime"));
  const mins = 45;
  try {
    const fmt = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
    t.textContent = fmt.format(start) + " (your time)";
  } catch (e) { /* keep UTC fallback */ }
  if (Date.now() > start.getTime() + mins * 60000) {
    box.classList.add("is-past");
    $(".up-label", box).lastChild.textContent = " Recorded · № 005 · notes coming soon";
  }
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  $("[data-ics]", box).addEventListener("click", () => {
    const end = new Date(start.getTime() + mins * 60000);
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AEON Labs//Sessions//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:session-005@getaeon.dev",
      "DTSTAMP:" + stamp(new Date()),
      "DTSTART:" + stamp(start),
      "DTEND:" + stamp(end),
      "SUMMARY:AEON Session 005 · Two agents\, one past",
      "DESCRIPTION:Live from the AEON Labs whiteboard. What happens when two agents remember the same event differently? Stream link is sent to the newsletter an hour before.",
      "LOCATION:Online",
      "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:AEON session starts in 15 minutes", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR",
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url; a.download = "aeon-session-005.ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast("Calendar file downloaded. Open it to add the session.");
  });
})();
