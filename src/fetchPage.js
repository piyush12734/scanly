const axios = require('axios');

const TIMEOUT_MS = 8000;
const MAX_CONTENT_LENGTH = 5 * 1024 * 1024; // 5MB cap, avoid huge downloads

/**
 * Custom error class so the route layer can distinguish "expected" failure
 * modes (bad input, timeout, non-HTML) from truly unexpected bugs.
 */
class AuditError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.name = 'AuditError';
    this.statusCode = statusCode; // HTTP status to send back to the client
    this.code = code; // machine-readable error code
  }
}

/**
 * Validates a URL string. Requires http/https protocol explicitly so we
 * don't accidentally try to "fetch" something like ftp:// or a bare string.
 */
function validateUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    throw new AuditError('URL is required.', 400, 'MISSING_URL');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AuditError('The provided URL is not valid.', 400, 'INVALID_URL');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new AuditError(
      'Only http and https URLs are supported.',
      400,
      'UNSUPPORTED_PROTOCOL'
    );
  }

  return parsed.toString();
}

/**
 * Fetches a URL and returns { html, status, responseTimeMs }.
 * Throws AuditError for timeouts, network failures, and non-HTML responses.
 */
async function fetchPage(rawUrl) {
  const url = validateUrl(rawUrl);

  const startedAt = Date.now();
  let response;

  try {
    response = await axios.get(url, {
      timeout: TIMEOUT_MS,
      maxContentLength: MAX_CONTENT_LENGTH,
      maxRedirects: 5,
      // Treat any status as "successful" at the HTTP layer so we can report
      // 404s etc. ourselves rather than throwing generic axios errors.
      validateStatus: () => true,
      headers: {
        'User-Agent': 'Scanly-Audit-Bot/1.0',
      },
    });
  } catch (err) {
    const responseTimeMs = Date.now() - startedAt;

    if (err.code === 'ECONNABORTED') {
      throw new AuditError(
        `Request timed out after ${TIMEOUT_MS}ms.`,
        504,
        'TIMEOUT'
      );
    }
    if (err.code === 'ENOTFOUND' || err.code === 'EAI_AGAIN') {
      throw new AuditError(
        'Could not resolve the domain. Check the URL and try again.',
        400,
        'DNS_ERROR'
      );
    }
    if (err.code === 'ECONNREFUSED') {
      throw new AuditError(
        'Connection refused by the target server.',
        502,
        'CONNECTION_REFUSED'
      );
    }
    throw new AuditError(
      'Failed to fetch the URL.',
      502,
      'FETCH_FAILED'
    );
    // (responseTimeMs currently unused on this path, kept for future logging)
    void responseTimeMs;
  }

  const responseTimeMs = Date.now() - startedAt;

  const contentType = (response.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('text/html')) {
    throw new AuditError(
      `Expected an HTML page but got content-type "${contentType || 'unknown'}".`,
      422,
      'NOT_HTML'
    );
  }

  return {
    html: typeof response.data === 'string' ? response.data : String(response.data),
    status: response.status,
    responseTimeMs,
  };
}

module.exports = { fetchPage, validateUrl, AuditError };
