// Public proof page: loads /api/proof/:id and re-checks the hash chain in the browser
// when the owner shared the entry text. Nothing here needs an API key.
(function () {
  const $ = (id) => document.getElementById(id);
  const ZERO = "0".repeat(64);
  const show = (id, on = true) => { $(id).hidden = !on; };
  const fmt = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const short = (h) => (h ? h.slice(0, 10) + "…" + h.slice(-6) : "");

  async function sha256(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  // Same rule the API uses when it seals a node.
  async function checkHere(nodes, withBodies) {
    let parent = ZERO;
    for (const n of nodes) {
      if (n.parent !== parent) return { valid: false, broken_at: n.id, reason: "parent_mismatch" };
      if (withBodies && !n.redacted) {
        const h = await sha256(JSON.stringify([n.index, n.kind, n.body, n.weight ?? null, n.parent, n.created]));
        if (h !== n.hash) return { valid: false, broken_at: n.id, reason: "hash_mismatch" };
      }
      parent = n.hash;
    }
    const last = nodes[nodes.length - 1];
    if (last && last.redacted) return { valid: false, broken_at: last.id, reason: "redacted_head" };
    return { valid: true, broken_at: null, reason: null };
  }

  function parseId(v) {
    const m = /prf_[0-9A-Za-z]{20}/.exec(v || "");
    return m ? m[0] : null;
  }

  async function load(id) {
    show("pf-open", false); show("pf-error", false); show("pf-result", false); show("pf-loading");
    let data;
    try {
      const r = await fetch("/api/proof/" + id, { headers: { Accept: "application/json" } });
      data = await r.json();
      if (!r.ok) throw new Error((data.error && data.error.message) || "Couldn't load this proof.");
    } catch (e) {
      show("pf-loading", false);
      $("pf-error").textContent = e.message || "Couldn't reach the API. Try again in a moment.";
      show("pf-error"); show("pf-open");
      return;
    }
    const local = await checkHere(data.nodes, data.bodies);
    const ok = data.verification.valid && local.valid;
    const broken = local.broken_at || data.verification.broken_at;

    document.title = `${data.agent} · Memory proof · AEON`;
    $("pf-title").textContent = data.agent;
    $("pf-lede").textContent = "A public record of this agent's memory. Its owner turned this link on, and can turn it off at any time.";
    $("pf-verdict").className = "pf-verdict " + (ok ? "ok" : "bad");
    $("pf-verdict-title").textContent = ok ? "Chain intact" : "Chain broken at " + broken;
    $("pf-verdict-sub").textContent = ok
      ? ` · ${data.nodes.length} entries, every link matches` + (data.verification.redacted ? `, ${data.verification.redacted} redacted` : "")
      : ` · ${(local.reason || data.verification.reason || "").replace("_", " ")}`;
    $("pf-agent").textContent = data.agent;
    $("pf-count").textContent = String(data.nodes.length);
    $("pf-created").textContent = fmt(data.created);
    $("pf-head").textContent = short(data.verification.head);
    $("pf-head").title = data.verification.head || "";
    $("pf-mode").textContent = data.bodies
      ? "Checked twice: by the AEON API, and again in your browser from the entries below."
      : "The owner shared hashes only, not the text. Your browser checked every parent link; the AEON API checked the hashes against the stored text.";
    $("pf-json").href = "/api/proof/" + id;

    const list = $("pf-chain");
    list.innerHTML = "";
    data.nodes.slice().reverse().forEach((n) => {
      const li = document.createElement("li");
      li.className = "pf-node" + (n.id === broken ? " is-broken" : "");
      const top = document.createElement("div");
      top.className = "pf-node-top";
      top.innerHTML = `<span class="pf-id"></span><span class="pf-kind"></span><time></time>`;
      top.children[0].textContent = n.id;
      top.children[1].textContent = n.kind;
      top.children[2].textContent = fmt(n.created);
      top.children[2].dateTime = n.created;
      li.appendChild(top);
      if (n.redacted) {
        const p = document.createElement("p");
        p.className = "pf-body pf-redacted";
        p.textContent = "Text removed by the owner (" + n.redacted.by + "). The hash stays, so the chain still checks.";
        li.appendChild(p);
      } else if (data.bodies && n.body) {
        const p = document.createElement("p");
        p.className = "pf-body";
        p.textContent = n.body;
        li.appendChild(p);
      }
      const h = document.createElement("p");
      h.className = "pf-hash";
      h.innerHTML = `<span>hash</span> <code></code> <span>parent</span> <code></code>`;
      h.children[1].textContent = short(n.hash); h.children[1].title = n.hash;
      h.children[3].textContent = n.parent === ZERO ? "origin" : short(n.parent); h.children[3].title = n.parent;
      li.appendChild(h);
      list.appendChild(li);
    });
    show("pf-loading", false); show("pf-result");
  }

  $("pf-open").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = parseId($("pf-input").value);
    if (!id) {
      $("pf-error").textContent = "That doesn't look like a proof link. It should contain an id starting with prf_.";
      show("pf-error");
      return;
    }
    history.replaceState(null, "", "?id=" + id);
    load(id);
  });

  const id = parseId(new URLSearchParams(location.search).get("id"));
  if (id) load(id); else show("pf-open");
})();
