<p align="center">
  <img src="og-image.png" alt="AEON" width="100%" />
</p>

<p align="center">
  <a href="https://getaeon.dev">getaeon.dev</a> ·
  <a href="https://getaeon.dev/docs">Docs</a> ·
  <a href="https://getaeon.dev/console">API keys</a> ·
  <a href="https://x.com/getaeon">@getaeon</a>
</p>

---

AEON gives an AI agent a memory that lives outside the conversation. You teach it
things, it seals each one into a hash-linked record, and when someone asks a
question it answers from that record and tells you which entries it used. If
nothing in the record covers the question, it says so.

This repository is the whole thing: the website, the developer console and the
API behind it.

## $AEON

```
0x5b79d5ee5b89569c45b576197ef9a7675608bdc6
```

This is the only official contract address. It is also posted on
[getaeon.dev](https://getaeon.dev) and by [@getaeon](https://x.com/getaeon).
Copycat tokens reuse the ticker, so search by the full address, not the name.
We never DM anyone first.

## Try the API

Make a free test key at [getaeon.dev/console](https://getaeon.dev/console), then:

```sh
export AEON_URL=https://www.getaeon.dev/api/v1
export AEON_API_KEY=aeon_sk_test_...

curl $AEON_URL/me -H "Authorization: Bearer $AEON_API_KEY"
```

| Method | Path | Scope | What it does |
|---|---|---|---|
| `GET` | `/me` | any | The key you're using, its scopes and limits |
| `POST` | `/agents` | `agents:write` | Create an agent `{ name, persona? }` |
| `GET` | `/agents` | `agents:read` | List this key's agents |
| `POST` | `/agents/:name/memories` | `agents:write` | Seal a memory `{ body, kind?, weight? }` |
| `GET` | `/agents/:name/memories?q=` | `agents:read` | Recall the closest memories |
| `POST` | `/agents/:name/ask` | `agents:write` | Ask `{ question }`, get an answer with citations |
| `GET` | `/agents/:name/verify` | `agents:read` | Recompute every hash in the record; `?since=<hash>` checks an old head is still in it |
| `POST` | `/agents/:name/share` | `agents:write` | Make a public proof link `{ bodies? }`; `DELETE` turns it off |
| `GET` | `/agents/:name/export` | `agents:read` | The whole record as one JSON file, `?download=1` to save it |
| `POST` | `/agents/:name/redact` | `agents:write` | Remove a memory's text `{ id, reason? }`, keep its hash |
| `GET` | `/api/proof/:id` | public | The chain behind a proof link, no key needed |
| `POST` | `/audit` | `audit:run` | Screen text for injection and other red flags |
| `POST` | `/api/keys/rotate` | revoke token | New secret for the same key `{ id, revoke_token, grace_minutes? }`, agents stay |

Full reference, error codes and limits: [getaeon.dev/docs](https://getaeon.dev/docs).

## How memory is stored

Every node carries the hash of the one before it:

```
hash = SHA-256(JSON [index, kind, body, weight, parent, created])
```

Change a single character in an old memory and `verify` reports the first node
where the chain stops matching. Node 0 holds the agent's persona.

To let other people check it, turn on a proof link:

```sh
curl -X POST $AEON_URL/agents/$AGENT/share   -H "Authorization: Bearer $AEON_API_KEY"   -H "Content-Type: application/json" -d '{"bodies": true}'
```

The returned `url` opens a public page (`proof.html`) that re-checks every hash
in the visitor's own browser, so they don't have to trust our server. Use
`"bodies": false` to share hashes without the text. `DELETE` on the same path
turns the link off.

Secret keys are never stored. The server keeps a SHA-256 of each key, its scopes
and expiry. Keys end in a 6-character checksum, so a mistyped key is rejected
before any lookup.

## Running it locally

Node 18 or newer, no dependencies.

```sh
git clone https://github.com/getaeon/aeon.git
cd aeon
npm run dev
```

Open http://localhost:5179. The dev server keeps data in memory, so it resets
when you stop it.

## Deploying

The site is static and the API runs as Vercel functions in `api/`.

1. Import the repository into Vercel. No build step.
2. Add Upstash for Redis from the Vercel Marketplace and connect it to the
   project. That sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. Deploy, then check `/api/health` returns `"storage": "connected"`.

Without a database every API route answers `503 storage_not_configured`.

## Layout

```
api/            serverless functions
  _lib.js       storage, auth, rate limits, hashing
  keys.js       create and revoke keys
  keys/rotate.js  swap a key's secret, keep its agents
  v1/           the public API
  proof/        public proof links, no key needed
tools/
  verify-export.js  check an export offline: node tools/verify-export.js file.json [--since old.json]
index.html      landing page
docs.html       handbook and API reference
console.html    key management and playground
proof.html      public memory proof page (proof.js)
keys.js         console logic
main.js         shared site behaviour
style.css       base styles
pro.css         layout and components
brand/          source files for the logo, banner and social card
scripts/        local dev server
```

## Security

Found something? Send a DM to @getaeon on X with the details instead of opening a
public issue. See [SECURITY.md](SECURITY.md).

## License

Code is MIT. The AEON name, logo and artwork in `brand/` are not covered by the
license. See [LICENSE](LICENSE).
