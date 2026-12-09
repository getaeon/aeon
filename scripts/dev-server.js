// Local stand-in for Vercel: serves the site and the api/ functions.
// Data lives in memory and is gone when you stop the server.
// Usage: npm run dev   (or: node scripts/dev-server.js [root] [port])
process.env.AEON_DEV = "1";
const http = require("http");
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const PORT = Number(process.argv[3] || 5179);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json", ".xml": "application/xml", ".txt": "text/plain" };

function findFn(parts) {
  // walk api/ resolving [param] folders, like Vercel
  let dir = path.join(ROOT, "api"), query = {};
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i], last = i === parts.length - 1;
    if (last && fs.existsSync(path.join(dir, p + ".js"))) return { file: path.join(dir, p + ".js"), query };
    if (fs.existsSync(path.join(dir, p)) && fs.statSync(path.join(dir, p)).isDirectory()) { dir = path.join(dir, p); continue; }
    const dynFile = last && fs.readdirSync(dir).find((f) => /^\[.+\]\.js$/.test(f));
    if (dynFile) { query[dynFile.slice(1, -4)] = decodeURIComponent(p); return { file: path.join(dir, dynFile), query }; }
    const dyn = fs.readdirSync(dir).find((f) => /^\[.+\]$/.test(f));
    if (!dyn) return null;
    query[dyn.slice(1, -1)] = decodeURIComponent(p);
    dir = path.join(dir, dyn);
  }
  const idx = path.join(dir, "index.js");
  return fs.existsSync(idx) ? { file: idx, query } : null;
}

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/api/")) {
    const fn = findFn(url.pathname.slice(5).split("/").filter(Boolean));
    if (!fn || path.basename(fn.file).startsWith("_")) { res.statusCode = 404; return res.end('{"error":"no function"}'); }
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      req.query = { ...Object.fromEntries(url.searchParams), ...fn.query };
      try { req.body = raw && /json/.test(req.headers["content-type"] || "") ? JSON.parse(raw) : raw; } catch (e) { req.body = raw; }
      Promise.resolve(require(fn.file)(req, res)).catch((e) => { console.error(e); res.statusCode = 500; res.end("crash"); });
    });
    return;
  }
  let p = url.pathname === "/" ? "/index.html" : url.pathname;
  let f = path.join(ROOT, p);
  if (!path.extname(f) && fs.existsSync(f + ".html")) f += ".html";
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; f = path.join(ROOT, "404.html"); }
  res.setHeader("Content-Type", TYPES[path.extname(f)] || "application/octet-stream");
  res.setHeader("Cache-Control", "no-store");
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log("AEON running at http://localhost:" + PORT));
