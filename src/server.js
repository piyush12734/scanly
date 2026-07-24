const express = require('express');
const path = require('path');
const { fetchPage, AuditError } = require('./fetchPage');
const { parseHtml } = require('./parser');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

/**
 * POST /api/audit
 * Body: { "url": "https://example.com" }
 * Success (200): { url, httpStatus, responseTimeMs, title, metaDescription,
 *                   h1Count, imagesMissingAlt, wordCount }
 * Failure (4xx/5xx): { error: { message, code } }
 */
app.post('/api/audit', async (req, res) => {
  const { url } = req.body || {};

  try {
    const { html, status, responseTimeMs } = await fetchPage(url);
    const parsed = parseHtml(html);

    res.status(200).json({
      url,
      httpStatus: status,
      responseTimeMs,
      ...parsed,
    });
  } catch (err) {
    if (err instanceof AuditError) {
      return res.status(err.statusCode).json({
        error: { message: err.message, code: err.code },
      });
    }

    // Unexpected/unhandled error — log server-side, never leak internals to client.
    console.error('Unexpected error in /api/audit:', err);
    res.status(500).json({
      error: { message: 'Something went wrong on our end.', code: 'INTERNAL_ERROR' },
    });
  }
});

// Simple health check, useful once deployed
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Scanly listening on port ${PORT}`);
  });
}

module.exports = app;
