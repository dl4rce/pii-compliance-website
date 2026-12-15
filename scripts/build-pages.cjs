const fs = require('node:fs');
const path = require('node:path');

const files = [
  '.nojekyll', 'index.html', 'de.html', 'assets/pii-filter-en.pdf', 'assets/pii-filter-de.pdf', 'imprint.html', 'privacy.html',
  'site.css', 'site.js', 'demo-engine.js', 'favicon.ico', 'THIRD_PARTY_NOTICES.md',
  'assets/favicon.svg', 'assets/og-image.svg', 'assets/hardware-exploded.svg',
  'assets/deployment-edge.svg', 'assets/deployment-loopback.svg', 'assets/deployment-isolated.svg',
  'assets/demo-examples.json', 'assets/document-examples.json',
  'assets/board-layout.json', 'assets/board-viewer.js'
];

function buildPages(root = path.resolve(__dirname, '..'), destination = path.join(root, 'dist')) {
  const target = path.resolve(destination);
  if (target === path.resolve(root) || !target.startsWith(path.resolve(root) + path.sep)) {
    throw new Error('Pages output must be a dedicated directory inside the repository');
  }
  fs.rmSync(target, { recursive: true, force: true });
  for (const relative of files) {
    const source = path.join(root, relative);
    if (!fs.lstatSync(source).isFile()) throw new Error(`Not a regular deployable file: ${relative}`);
    const output = path.join(target, relative);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.copyFileSync(source, output);
  }
  return files;
}

if (require.main === module) console.log(`Prepared ${buildPages().length} allowlisted website files in dist/.`);
module.exports = { buildPages, files };
