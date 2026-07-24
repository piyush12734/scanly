# Scanly

A small web tool that audits any URL: fetches the page and reports HTTP status,
response time, title, meta description, H1 count, images missing alt text, and
approximate word count.

Live: [https://scanly-hvbp.onrender.com](https://scanly-hvbp.onrender.com)

## Setup

Requires Node.js 18+.

```bash
git clone <your-repo-url>
cd scanly
npm install
npm start
```

The app runs at `http://localhost:3000`. Open it in a browser and enter a URL.

### Running tests

```bash
npm test
```

Runs the Jest suite in `tests/parser.test.js` — 1 happy-path test and 6
failure/edge-case tests against the parsing logic.

## API contract

### `POST /api/audit`

**Request body:**
```json
{ "url": "https://example.com" }
```

**Success response — `200 OK`:**
```json
{
  "url": "https://example.com",
  "httpStatus": 200,
  "responseTimeMs": 184,
  "title": "Example Domain",
  "metaDescription": null,
  "h1Count": 1,
  "imagesMissingAlt": 0,
  "wordCount": 28
}
```

Note: `httpStatus` reflects whatever the target page returned (e.g. `404`),
not the status of this API call. A page that itself 404s is still valid HTML
and gets fully parsed and returned as a `200` from this endpoint — see
[Design decision 1](#1-a-target-pages-http-status-is-data-not-an-error).

**Error responses:**

| Status | Code | When |
|---|---|---|
| 400 | `MISSING_URL` | No `url` field in the request body |
| 400 | `INVALID_URL` | `url` isn't a parseable URL |
| 400 | `UNSUPPORTED_PROTOCOL` | `url` isn't `http://` or `https://` |
| 400 | `DNS_ERROR` | Domain doesn't resolve |
| 422 | `NOT_HTML` | Target responded with a non-HTML content type |
| 502 | `CONNECTION_REFUSED` | Target refused the connection |
| 502 | `FETCH_FAILED` | Other network-level failure |
| 504 | `TIMEOUT` | Target didn't respond within 8 seconds |
| 500 | `INTERNAL_ERROR` | Unexpected server-side error |

All errors share this shape:
```json
{ "error": { "message": "Human-readable message.", "code": "MACHINE_CODE" } }
```

### `GET /api/health`

Returns `{ "status": "ok" }`. Used to confirm the service is up.

## Design decisions

### 1. A target page's HTTP status is data, not an error

If the audited page returns a `404` or `500`, that's still a successful audit
— the tool reports what it found, including a valid parse of the 404 page's
own HTML. I only treat something as an *audit failure* (4xx/5xx from this
API) when the audit itself couldn't be completed: bad input, DNS failure,
timeout, or a non-HTML response. Conflating "the target page returned an
error status" with "the audit failed" would make the tool far less useful —
checking a page's error-page quality is a legitimate audit use case, not an
edge case to reject.

### 2. Parsing logic is a pure function, separate from the network layer

`parseHtml(html)` in `src/parser.js` takes a plain string and returns a plain
object — no network calls, no `req`/`res`, no exceptions on malformed input.
`src/fetchPage.js` handles everything network-related (timeouts, DNS,
content-type checks) and throws a typed `AuditError` that the route layer
translates into an HTTP response. This split made the parser trivially unit
testable (see `tests/parser.test.js`) without mocking HTTP at all, and kept
the route handler (`src/server.js`) thin — it's just orchestration and error
mapping, nothing to unit test in isolation.

### 3. An 8-second timeout, and a hard cap on non-HTML content types

Real audits need to fail fast rather than hang: 8 seconds is enough for the
overwhelming majority of legitimate pages while keeping a single slow/dead
URL from blocking the tool for too long. Separately, I reject non-`text/html`
responses (PDFs, images, raw JSON APIs) before attempting to parse them as
HTML, since parsing a non-HTML body would either crash the parser or silently
return meaningless/empty results — a clear `422 NOT_HTML` error is more
honest than a report full of `null`s and zeros.

## What I'd change with another day

The word-count logic is a simple whitespace split (`text.split(' ').length`)
over the visible text of `<body>`. It's a reasonable approximation but treats
`"word,"` as one token including punctuation, doesn't handle non-Latin
scripts' word boundaries, and counts navigation/footer boilerplate the same
as main content. A more accurate version would strip punctuation before
splitting and optionally try to isolate main content (e.g. via a readability-
style heuristic) before counting.

## AI usage note

Built with help from Claude (Anthropic) for scaffolding the Express routes,
parser structure, and test cases. I reviewed and adjusted the error-handling
branches, timeout value, and the word-count/H1 design decisions myself, and
ran the manual test matrix (invalid URL, DNS failure, timeout, non-HTML,
real 404 page) against a live browser session to confirm actual behavior
before writing this up.
