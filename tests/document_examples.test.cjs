const test = require('node:test');
const assert = require('node:assert/strict');
const examples = require('../assets/document-examples.json');
const { buildDocuments } = require('../scripts/generate-documents.cjs');
const { redact } = require('../demo-engine.js');

test('corpus contains 100 genuinely varied pages reproducible from its source', () => {
  assert.deepEqual(buildDocuments(), examples, 'Regenerate the document fixture after editing templates');
  assert.equal(examples.length, 100);
  assert.equal(new Set(examples.map(doc => doc.id)).size, 100);
  assert.equal(new Set(examples.map(doc => doc.reference)).size, 100);
  const categories = new Map();
  for (const doc of examples) categories.set(doc.category, (categories.get(doc.category) || 0) + 1);
  assert.equal(categories.size, 20);
  assert.ok([...categories.values()].every(count => count === 5));
  assert.deepEqual([...new Set(examples.map(doc => doc.language))].sort(), ['de', 'en']);
  // Replacing identifiers, references and amounts must not collapse pages to renamed copies.
  const bodies = examples.map(doc => redact(doc.text, doc.spans).replace(/DEMO-\d+|\d[\d.,]*/g, '#'));
  assert.equal(new Set(bodies).size, 100);
});

test('every page has exact nonoverlapping spans and masks every annotated value', () => {
  for (const doc of examples) {
    assert.ok(doc.text.length > 1000 && doc.text.length < 1800, doc.id);
    assert.ok(!doc.text.includes('{{'), `Unexpanded template in ${doc.id}`);
    let end = 0;
    for (const span of doc.spans) {
      assert.ok(span.start >= end && span.end > span.start, doc.id);
      assert.equal(doc.text.slice(span.start, span.end), span.text, doc.id);
      end = span.end;
    }
    const masked = redact(doc.text, doc.spans);
    for (const span of doc.spans) assert.ok(!masked.includes(span.text), `${doc.id}: leaked ${span.label}`);
    for (const match of doc.text.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)) {
      assert.ok(match[0].endsWith('@example.com') || match[0].endsWith('@example.org'));
      assert.ok(doc.spans.some(span => span.label === 'EMAIL' && span.start === match.index && span.end === match.index + match[0].length));
    }
    for (const span of doc.spans.filter(span => span.label === 'PHONE')) assert.match(span.text, /^\+44 7700 900\d{3}$/);
    assert.match(doc.text, /fictional|erfunden/);
  }
});
