const { parseHtml } = require('../src/parser');

describe('parseHtml', () => {
  // --- Happy path -----------------------------------------------------

  test('parses a well-formed page and extracts all fields correctly', () => {
    const html = `
      <html>
        <head>
          <title>My Page</title>
          <meta name="description" content="A test page for Scanly">
        </head>
        <body>
          <h1>Heading One</h1>
          <img src="a.jpg" alt="a labelled photo">
          <img src="b.jpg">
          <p>Some sample text here for word counting purposes.</p>
        </body>
      </html>`;

    const result = parseHtml(html);

    expect(result.title).toBe('My Page');
    expect(result.metaDescription).toBe('A test page for Scanly');
    expect(result.h1Count).toBe(1);
    expect(result.imagesMissingAlt).toBe(1); // only b.jpg lacks alt
    // "Heading One" (2 words) + the <p> text (8 words) = 10.
    // Word count covers all visible body text, not just <p> tags.
    expect(result.wordCount).toBe(10);
  });

  // --- Failure / edge cases --------------------------------------------

  test('returns null title/description when tags are missing, without throwing', () => {
    const html = `<html><body><h1>Just a heading</h1></body></html>`;

    const result = parseHtml(html);

    expect(result.title).toBeNull();
    expect(result.metaDescription).toBeNull();
    expect(result.h1Count).toBe(1);
    expect(result.imagesMissingAlt).toBe(0);
  });

  test('handles non-HTML input (e.g. a JSON string) without throwing', () => {
    const input = '{"just": "some json", "not": "html"}';

    expect(() => parseHtml(input)).not.toThrow();

    const result = parseHtml(input);
    expect(result.h1Count).toBe(0);
    expect(result.imagesMissingAlt).toBe(0);
    expect(result.title).toBeNull();
  });

  test('handles an empty string without throwing and returns zeroed-out fields', () => {
    const result = parseHtml('');

    expect(result).toEqual({
      title: null,
      metaDescription: null,
      h1Count: 0,
      imagesMissingAlt: 0,
      wordCount: 0,
    });
  });

  test('treats alt="" (empty but present) as missing alt text', () => {
    const html = `<html><body><img src="x.jpg" alt=""></body></html>`;

    const result = parseHtml(html);

    expect(result.imagesMissingAlt).toBe(1);
  });

  test('excludes <script> and <style> content from the word count', () => {
    const html = `
      <html>
        <body>
          <p>Three real words.</p>
          <script>this should definitely not be counted as words</script>
          <style>.this-should-not-count-either { color: red; }</style>
        </body>
      </html>`;

    const result = parseHtml(html);

    expect(result.wordCount).toBe(3);
  });

  test('counts multiple H1 tags rather than assuming only one', () => {
    const html = `<html><body><h1>First</h1><h1>Second</h1></body></html>`;

    const result = parseHtml(html);

    expect(result.h1Count).toBe(2);
  });
});
