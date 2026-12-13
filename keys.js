// AEON developer console. Talks to the real API under /api.
// The browser keeps a list of the keys it created (name, last 4, revoke token),
// never the secret itself. The secret is shown once, right after creation.
(() => {
  if (!document.getElementById("key-form")) return;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const KEYS = "aeon-keys-v2";
  const LOGS = "aeon-logs-v2";
  const API = location.origin + "/api";
  ["aeon-api-keys", "aeon-api-logs"].forEach((k) => localStorage.removeItem(k)); // old browser-only sandbox

  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const say = (text, ok) => { const m = $("#key-form .form-msg"); m.textContent = text; m.className = "form-msg " + (ok ? "ok" : "err"); };
  const notify = (t) => { if (typeof toast === "function") toast(t); };

  const fmtDate = (ts) => new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  function ago(ts) {
    if (!ts) return "Never";
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 10) return "Just now";
    if (s < 60) return s + "s ago";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    return Math.floor(s / 86400) + "d ago";
  }
  const isExpired = (k) => k.expires && Date.now() > k.expires;
  const STATUS = { 200: "OK", 201: "Created", 204: "No Content", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed", 409: "Conflict", 429: "Too Many Requests", 500: "Server Error", 503: "Unavailable" };

  let lastSecret = null; // memory only
  let envFilter = "all";

  /* ---------- api health ---------- */
  async function checkHealth() {
    const el = $("#api-status");
    try {
      const r = await fetch(API + "/health", { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (r.ok) el.innerHTML = '<span class="ok-dot"></span> API operational<small>v1 · storage connected</small>';
      else if (j.storage === "not_configured") el.innerHTML = '<span class="ok-dot warn"></span> Database not connected<small>keys can\'t be created yet</small>';
      else el.innerHTML = '<span class="ok-dot bad"></span> API degraded<small>status ' + r.status + "</small>";
    } catch (e) {
      el.innerHTML = '<span class="ok-dot bad"></span> API unreachable<small>check your connection</small>';
    }
  }

  /* ---------- keys table ---------- */
  function renderKeys() {
    const keys = read(KEYS);
    const q = $("#key-search").value.trim().toLowerCase();
    const shown = keys.filter((k) => (envFilter === "all" || k.env === envFilter) && (!q || k.name.toLowerCase().includes(q) || k.last4.toLowerCase().includes(q)));
    $("#key-rows").innerHTML = shown.map((k) => {
      const status = isExpired(k) ? '<span class="st bad">Expired</span>'
        : `<span class="st ok">Active</span><small>${k.expires ? "until " + fmtDate(k.expires) : "no expiry"}</small>`;
      return `<tr data-id="${esc(k.id)}">
        <td><b class="kname">${esc(k.name)}</b><span class="pill ${k.env}">${k.env}</span></td>
        <td><code class="kmask">aeon_sk_${k.env}_••••${esc(k.last4)}</code></td>
        <td class="scopes-cell">${k.scopes.map((s) => `<span>${esc(s)}</span>`).join("")}</td>
        <td>${fmtDate(k.created)}</td>
        <td>${ago(k.lastUsed)}</td>
        <td class="st-cell">${status}</td>
        <td class="key-acts"><button class="revoke rotate" type="button" data-rotate="${esc(k.id)}"${isExpired(k) ? " disabled" : ""}>Rotate</button><button class="revoke" type="button" data-revoke="${esc(k.id)}">Revoke</button></td>
      </tr>`;
    }).join("");
    const active = keys.filter((k) => !isExpired(k)).length;
    $("#key-empty").hidden = keys.length > 0;
    $("#key-none").hidden = !(keys.length && !shown.length);
    $(".dtable", $("#keys")).hidden = !shown.length;
    $("#nav-count").textContent = active;
    $("#st-active").textContent = active;
  }

  /* ---------- stats & logs ---------- */
  function renderStats() {
    const logs = read(LOGS);
    const day = logs.filter((l) => Date.now() - l.t < 864e5);
    const errs = day.filter((l) => l.status >= 400 || l.status === 0).length;
    $("#st-req").textContent = day.length.toLocaleString();
    $("#st-err").textContent = day.length ? Math.round((errs / day.length) * 100) + "%" : "0%";
    $("#st-err-sub").textContent = day.length ? `${errs} of ${day.length} failed` : "no requests yet";
    const last = logs[0];
    $("#st-last").textContent = last ? ago(last.t) : "·";
    $("#st-last-sub").textContent = last ? `${last.method} ${last.path.split("?")[0]} · ${last.status || "network"}` : "waiting for traffic";
    const bins = new Array(12).fill(0);
    day.forEach((l) => { bins[11 - Math.min(11, Math.floor((Date.now() - l.t) / 72e5))]++; });
    const max = Math.max(1, ...bins);
    const pts = bins.map((v, i) => `${(i / 11) * 120},${30 - (v / max) * 26}`).join(" ");
    $("#st-spark").innerHTML = `<polyline points="0,32 ${pts} 120,32" class="spark-fill"/><polyline points="${pts}" class="spark-line"/>`;
  }
  function renderLogs() {
    const logs = read(LOGS);
    $("#log-rows").innerHTML = logs.slice(0, 100).map((l) => `<tr>
      <td>${fmtTime(l.t)}</td>
      <td><span class="meth ${l.method.toLowerCase()}">${l.method}</span> <code>${esc(l.path)}</code></td>
      <td><span class="code-pill c${String(l.status)[0]}">${l.status || "ERR"}</span></td>
      <td>${l.ms} ms</td>
      <td>${l.key ? esc(l.key) : '<span class="muted">none</span>'}</td>
      <td><code class="muted">${esc(l.id || "·")}</code></td>
    </tr>`).join("");
    $("#log-empty").hidden = logs.length > 0;
    $(".dtable.logs").hidden = !logs.length;
  }
  const renderAll = () => { renderKeys(); renderStats(); renderLogs(); };

  function logRequest(entry) {
    const logs = read(LOGS);
    logs.unshift({ t: Date.now(), ...entry });
    write(LOGS, logs.slice(0, 100));
  }

  /* ---------- create key ---------- */
  function openCreate() {
    $("#mk-form-step").hidden = false;
    $("#mk-reveal-step").hidden = true;
    $("#mk-eyebrow").textContent = "Key created";
    $("#mk-rotated").hidden = true;
    $("#key-form").reset();
    say("", true);
    openModal("modal-key");
    setTimeout(() => $("#k-name").focus(), 60);
  }
  $$("[data-new-key]").forEach((b) => b.addEventListener("click", openCreate));

  $("#key-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $('#key-form button[type="submit"]');
    if (btn.disabled) return;
    const nameEl = $("#k-name");
    const name = nameEl.value.trim();
    const scopes = $$('#key-form input[name="scope"]:checked').map((i) => i.value);
    if (!name) { nameEl.focus(); return say("Give the key a name so you can recognise it later.", false); }
    if (!/^[\w .-]+$/.test(name)) return say("Use letters, numbers, spaces, dots, dashes or underscores.", false);
    if (read(KEYS).some((k) => k.name.toLowerCase() === name.toLowerCase())) return say("You already have a key with that name.", false);
    if (!scopes.length) return say("Pick at least one permission.", false);

    btn.disabled = true;
    say("Creating…", true);
    const t0 = performance.now();
    let r, j;
    try {
      r = await fetch(API + "/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, env: $("#k-env").value, expires_in_days: Number($("#k-exp").value), scopes }),
      });
      j = await r.json();
    } catch (err) {
      btn.disabled = false;
      return say("Couldn't reach the API. Check your connection and try again.", false);
    }
    btn.disabled = false;
    logRequest({ method: "POST", path: "/api/keys", status: r.status, ms: Math.round(performance.now() - t0), key: name, id: r.headers.get("X-Request-Id") });
    if (!r.ok) { renderAll(); return say((j.error && j.error.message) || "The key couldn't be created.", false); }

    const keys = read(KEYS);
    keys.unshift({
      id: j.id, name: j.name, env: j.env, scopes: j.scopes, last4: j.last4,
      created: Date.parse(j.created), expires: j.expires ? Date.parse(j.expires) : 0,
      revokeToken: j.revoke_token, lastUsed: 0,
    });
    write(KEYS, keys);
    lastSecret = j.secret;
    $("#pg-use-new").hidden = false;
    renderAll();

    $("#reveal-key").textContent = j.secret;
    $("#ack").checked = false;
    $("#reveal-done").disabled = true;
    setSnip("curl");
    $("#mk-form-step").hidden = true;
    $("#mk-reveal-step").hidden = false;
  });

  const SNIPS = {
    curl: (k) => `# check the key works\ncurl ${API}/v1/me \\\n  -H "Authorization: Bearer ${k}"`,
    node: (k) => `// AEON_API_KEY=${k.slice(0, 16)}… in your .env\nconst res = await fetch("${API}/v1/agents", {\n  headers: { Authorization: "Bearer " + process.env.AEON_API_KEY },\n});\nconsole.log(await res.json());`,
    python: (k) => `# AEON_API_KEY=${k.slice(0, 16)}… in your environment\nimport os, requests\n\nr = requests.get(\n    "${API}/v1/agents",\n    headers={"Authorization": "Bearer " + os.environ["AEON_API_KEY"]},\n)\nprint(r.json())`,
  };
  function setSnip(which) {
    $$("[data-snip]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.snip === which)));
    $("#snip-code").textContent = SNIPS[which]($("#reveal-key").textContent);
  }
  $$("[data-snip]").forEach((b) => b.addEventListener("click", () => setSnip(b.dataset.snip)));

  $("#dl-env").addEventListener("click", () => {
    const blob = new Blob([`# AEON (${new Date().toISOString().slice(0, 10)})\nAEON_API_KEY=${$("#reveal-key").textContent}\nAEON_API_URL=${API}/v1\n`], { type: "text/plain" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: ".env" });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    notify(".env file downloaded");
  });
  $("#ack").addEventListener("change", (e) => { $("#reveal-done").disabled = !e.target.checked; });
  function finishReveal() {
    $("#reveal-key").textContent = "";
    $("#snip-code").textContent = "";
    closeModal($("#modal-key"));
  }
  $("#reveal-done").addEventListener("click", () => { finishReveal(); notify("Key saved. From now on only the last 4 characters are shown."); });
  $("#try-key").addEventListener("click", () => {
    finishReveal();
    $("#pg-key").value = lastSecret;
    $("#pg-endpoint").value = "create";
    syncEndpoint();
    loadAgents();
    setTimeout(() => $("#playground").scrollIntoView({ behavior: "smooth", block: "start" }), 380);
  });

  /* ---------- table actions ---------- */
  $("#key-search").addEventListener("input", renderKeys);
  $$("[data-env-filter]").forEach((b) => b.addEventListener("click", () => {
    envFilter = b.dataset.envFilter;
    $$("[data-env-filter]").forEach((x) => x.classList.toggle("is-on", x === b));
    renderKeys();
  }));
  // Rotate: new secret, same key id and agents. The old secret works 60 more minutes.
  $("#key-rows").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-rotate]");
    if (!btn) return;
    if (!btn.classList.contains("armed")) {
      btn.classList.add("armed"); btn.textContent = "Confirm";
      clearTimeout(btn._t);
      btn._t = setTimeout(() => { btn.classList.remove("armed"); btn.textContent = "Rotate"; }, 4000);
      return;
    }
    clearTimeout(btn._t);
    btn.disabled = true; btn.textContent = "Rotating…";
    const key = read(KEYS).find((k) => k.id === btn.dataset.rotate);
    const t0 = performance.now();
    let r, j;
    try {
      r = await fetch(API + "/keys/rotate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: key.id, revoke_token: key.revokeToken, grace_minutes: 60 }),
      });
      j = await r.json();
    } catch (err) {
      btn.disabled = false; btn.classList.remove("armed"); btn.textContent = "Rotate";
      return notify("Couldn't reach the API. The key wasn't changed.");
    }
    logRequest({ method: "POST", path: "/api/keys/rotate", status: r.status, ms: Math.round(performance.now() - t0), key: key.name, id: r.headers.get("X-Request-Id") });
    if (!r.ok) {
      btn.disabled = false; btn.classList.remove("armed"); btn.textContent = "Rotate";
      renderAll();
      return notify((j.error && j.error.message) || "Couldn't rotate the key.");
    }
    const keys = read(KEYS);
    const k = keys.find((x) => x.id === key.id);
    k.last4 = j.last4; k.revokeToken = j.revoke_token; k.lastUsed = 0;
    write(KEYS, keys);
    lastSecret = j.secret;
    renderAll();
    $("#mk-form-step").hidden = true;
    $("#mk-reveal-step").hidden = false;
    $("#mk-eyebrow").textContent = "Key rotated";
    $("#mk-rotated").hidden = false;
    $("#reveal-key").textContent = j.secret;
    $("#ack").checked = false;
    $("#reveal-done").disabled = true;
    setSnip("curl");
    openModal("modal-key");
  });
  $("#key-rows").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-revoke]");
    if (!btn) return;
    if (!btn.classList.contains("armed")) {
      btn.classList.add("armed"); btn.textContent = "Confirm";
      clearTimeout(btn._t);
      btn._t = setTimeout(() => { btn.classList.remove("armed"); btn.textContent = "Revoke"; }, 4000);
      return;
    }
    clearTimeout(btn._t);
    btn.disabled = true; btn.textContent = "Revoking…";
    const key = read(KEYS).find((k) => k.id === btn.dataset.revoke);
    const t0 = performance.now();
    try {
      const r = await fetch(API + "/keys", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: key.id, revoke_token: key.revokeToken }),
      });
      logRequest({ method: "DELETE", path: "/api/keys", status: r.status, ms: Math.round(performance.now() - t0), key: key.name, id: r.headers.get("X-Request-Id") });
      if (!r.ok && r.status !== 404) {
        const j = await r.json().catch(() => ({}));
        btn.disabled = false; btn.classList.remove("armed"); btn.textContent = "Revoke";
        renderAll();
        return notify((j.error && j.error.message) || "Couldn't revoke the key.");
      }
    } catch (err) {
      btn.disabled = false; btn.classList.remove("armed"); btn.textContent = "Revoke";
      return notify("Couldn't reach the API. The key is still active.");
    }
    write(KEYS, read(KEYS).filter((k) => k.id !== key.id));
    renderAll();
    notify("Key revoked. Requests using it now return 401.");
  });
  $("#logs-clear").addEventListener("click", () => { write(LOGS, []); renderLogs(); renderStats(); notify("Logs cleared"); });

  /* ---------- playground ---------- */
  // Bodies start empty: whatever you send is your own data.
  const ENDPOINTS = {
    me: { method: "GET", path: "/v1/me", scope: null },
    create: { method: "POST", path: "/v1/agents", scope: "agents:write", body: { name: "", persona: "" } },
    list: { method: "GET", path: "/v1/agents", scope: "agents:read" },
    seal: { method: "POST", path: "/v1/agents/{agent}/memories", scope: "agents:write", body: { body: "", kind: "fact", weight: 0.5 } },
    recall: { method: "GET", path: "/v1/agents/{agent}/memories?q=", scope: "agents:read" },
    ask: { method: "POST", path: "/v1/agents/{agent}/ask", scope: "agents:write", body: { question: "" } },
    verify: { method: "GET", path: "/v1/agents/{agent}/verify", scope: "agents:read" },
    since: { method: "GET", path: "/v1/agents/{agent}/verify?since=", scope: "agents:read" },
    export: { method: "GET", path: "/v1/agents/{agent}/export", scope: "agents:read" },
    share: { method: "POST", path: "/v1/agents/{agent}/share", scope: "agents:write", body: { bodies: true } },
    redact: { method: "POST", path: "/v1/agents/{agent}/redact", scope: "agents:write", body: { id: "", reason: "" } },
    audit: { method: "POST", path: "/v1/audit", scope: "audit:run", body: { text: "" } },
  };
  const agentName = () => $("#pg-agent").value.trim();
  function fillPath() {
    const ep = ENDPOINTS[$("#pg-endpoint").value];
    const name = agentName();
    $("#pg-path").value = "/api" + ep.path.replace("{agent}", name ? encodeURIComponent(name) : "{agent}");
  }
  function syncEndpoint() {
    const ep = ENDPOINTS[$("#pg-endpoint").value];
    $("#pg-method").textContent = ep.method;
    $("#pg-method").className = "meth " + ep.method.toLowerCase();
    $("#pg-agent-wrap").hidden = !ep.path.includes("{agent}");
    fillPath();
    $("#pg-body-wrap").hidden = !ep.body;
    $("#pg-body").value = ep.body ? JSON.stringify(ep.body, null, 2) : "";
    $("#pg-scope").innerHTML = ep.scope ? `Requires <code>${ep.scope}</code>` : "Any valid key";
  }
  $("#pg-endpoint").addEventListener("change", syncEndpoint);
  $("#pg-agent").addEventListener("input", fillPath);

  // Fill the agent picker from the agents this key really owns.
  let loadedFor = "";
  async function loadAgents(force) {
    const secret = $("#pg-key").value.trim();
    if (!/^aeon_sk_(test|live)_[0-9A-Za-z]{40}$/.test(secret) || (!force && secret === loadedFor)) return;
    loadedFor = secret;
    try {
      const r = await fetch(API + "/v1/agents", { headers: { Authorization: "Bearer " + secret } });
      const j = await r.json();
      if (!r.ok) { $("#pg-agent-hint").textContent = (j.error && j.error.message) || "Couldn't load agents for this key."; return; }
      const names = j.data.map((a) => a.name);
      $("#pg-agents").innerHTML = names.map((n) => `<option value="${esc(n)}"></option>`).join("");
      $("#pg-agent-hint").textContent = names.length
        ? `This key has ${names.length} agent${names.length > 1 ? "s" : ""}: ${names.join(", ")}`
        : "This key has no agents yet. Use Create agent first.";
      if (!agentName() && names.length) { $("#pg-agent").value = names[0]; fillPath(); }
    } catch (e) { loadedFor = ""; }
  }
  $("#pg-key").addEventListener("change", () => loadAgents());
  $("#pg-key").addEventListener("paste", () => setTimeout(() => loadAgents(), 0));
  $("#pg-use-new").addEventListener("click", () => { if (lastSecret) { $("#pg-key").value = lastSecret; loadAgents(); } });

  function highlight(json) {
    return esc(json).replace(/(&quot;(?:[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?/g, (m, str, colon, lit) => {
      if (str) return colon ? `<span class="j-k">${str}</span>${colon}` : `<span class="j-s">${str}</span>`;
      if (lit) return `<span class="j-b">${lit}</span>`;
      return `<span class="j-n">${m}</span>`;
    });
  }

  $("#pg-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const send = $("#pg-send");
    if (send.disabled) return;
    const ep = ENDPOINTS[$("#pg-endpoint").value];
    let path = $("#pg-path").value.trim();
    if (!path.startsWith("/api/")) path = "/api/" + path.replace(/^\/+/, "");
    if (path.includes("{agent}")) {
      $("#pg-agent").focus();
      $("#pg-agent-hint").textContent = "Type the name of one of your agents first.";
      return;
    }
    const secret = $("#pg-key").value.trim();
    const headers = {};
    if (secret) headers.Authorization = "Bearer " + secret;
    let payload;
    if (ep.body) { headers["Content-Type"] = "application/json"; payload = $("#pg-body").value; }

    send.disabled = true;
    $("#pg-status").className = "status pending";
    $("#pg-status").textContent = "Sending…";
    const t0 = performance.now();
    let status = 0, body, reqId = "", remaining = "·";
    try {
      const r = await fetch(location.origin + path, { method: ep.method, headers, body: payload });
      status = r.status;
      reqId = r.headers.get("X-Request-Id") || "";
      remaining = r.headers.get("RateLimit-Remaining") ?? "·";
      const text = await r.text();
      try { body = JSON.parse(text); } catch (err) { body = { raw: text.slice(0, 2000) }; }
    } catch (err) {
      body = { error: { code: "network_error", message: "The request didn't reach the API. Check your connection." } };
    }
    const ms = Math.round(performance.now() - t0);

    const ok = status && status < 400;
    $("#pg-status").className = "status " + (ok ? "ok" : status === 429 ? "warn" : "bad");
    $("#pg-status").textContent = status ? `${status} ${STATUS[status] || ""}` : "Network error";
    $("#pg-meta").innerHTML = `<span>${ms} ms</span>${reqId ? `<span>x-request-id: <code>${esc(reqId)}</code></span>` : ""}<span>ratelimit-remaining: ${esc(remaining)}</span>`;
    $("#pg-out").innerHTML = "<code>" + highlight(JSON.stringify(body, null, 2)) + "</code>";
    if (status === 201 && body && body.object === "agent") { $("#pg-agent").value = body.name; loadAgents(true); }

    const keys = read(KEYS);
    const k = secret ? keys.find((x) => secret.endsWith(x.last4) && secret.includes("_" + x.env + "_")) : null;
    if (k && status && status !== 401) { k.lastUsed = Date.now(); write(KEYS, keys); }
    logRequest({ method: ep.method, path, status, ms, key: k ? k.name : secret ? "••••" + secret.slice(-4) : "", id: reqId });
    renderAll();
    send.disabled = false;
  });

  /* ---------- "Try" buttons ---------- */
  $$("[data-try]").forEach((b) => b.addEventListener("click", () => {
    $("#pg-endpoint").value = b.dataset.try;
    syncEndpoint();
    const pg = $("#playground");
    const header = $(".site-header");
    const y = pg.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0) - 16;
    if (typeof smoothTo === "function") smoothTo(y); else window.scrollTo({ top: y, behavior: "smooth" });
    const keyInput = $("#pg-key");
    if (!keyInput.value && lastSecret) { keyInput.value = lastSecret; loadAgents(); }
    setTimeout(() => (keyInput.value ? $("#pg-send") : keyInput).focus({ preventScroll: true }), 700);
    if (!read(KEYS).length) notify("Create a key first. It's free and takes a few seconds.");
  }));

  /* ---------- sidebar scrollspy ---------- */
  const links = $$(".dash-nav a[href^='#']");
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      links.forEach((a) => a.classList.toggle("is-active", a.getAttribute("href") === "#" + en.target.id));
    });
  }, { rootMargin: "-35% 0px -60% 0px" });
  ["overview", "uses", "keys", "playground", "logs"].forEach((id) => spy.observe(document.getElementById(id)));

  syncEndpoint();
  renderAll();
  checkHealth();
  setInterval(renderStats, 30000);
})();
