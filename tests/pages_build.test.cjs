const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { buildPages, files } = require('../scripts/build-pages.cjs');

function walk(root, prefix = '') {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const relative = prefix ? prefix + '/' + entry.name : entry.name;
    return entry.isDirectory() ? walk(path.join(root, entry.name), relative) : [relative];
  });
}

test('Pages output contains only runtime allowlist and removes stale internal files', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pii-pages-'));
  try {
    for (const relative of files) {
      const target = path.join(root, relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(__dirname, '..', relative), target);
    }
    fs.mkdirSync(path.join(root, 'dist/docs'), { recursive: true });
    fs.writeFileSync(path.join(root, 'dist/docs/internal.txt'), 'must not publish');
    fs.mkdirSync(path.join(root, 'docs'));
    fs.writeFileSync(path.join(root, 'docs/private.txt'), 'not part of site');
    buildPages(root);
    assert.deepEqual(walk(path.join(root, 'dist')).sort(), [...files].sort());
    assert.equal(fs.existsSync(path.join(root, 'docs/private.txt')), true);
    assert.throws(() => buildPages(root, root), /dedicated directory/);
    assert.throws(() => buildPages(root, path.dirname(root)), /dedicated directory/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
