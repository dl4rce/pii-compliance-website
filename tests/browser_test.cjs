const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const screenshotDir = process.env.SCREENSHOT_DIR;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
  response.end(fs.readFileSync(file));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const options = { headless: true };
  if (process.env.BROWSER_EXECUTABLE) options.executablePath = process.env.BROWSER_EXECUTABLE;
  else options.channel = 'chrome';
  const browser = await chromium.launch(options);
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    const external = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('request', request => { if (new URL(request.url()).hostname !== '127.0.0.1') external.push(request.url()); });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.locator('#output mark').first().waitFor();

    const font = await page.locator('body').evaluate(element => getComputedStyle(element).fontFamily);
    assert.ok(!/^Times/.test(font), `Body font reset to ${font}`);
    assert.ok((await page.locator('#output').innerText()).includes('[PER]'));
    await page.locator('#input').fill('Contact new.person@example.com; call +49 170 1234567.');
    assert.equal(await page.locator('#output').innerText(), 'Contact [EMAIL]; call [PHONE].');
    assert.ok((await page.locator('#input-hint').innerText()).includes('Names are not inferred'));
    const email = page.locator('.filter-chip').filter({ hasText: /^EMAIL$/ });
    await email.click();
    assert.equal(await email.getAttribute('aria-pressed'), 'false');
    assert.ok((await page.locator('#output').innerText()).includes('new.person@example.com'));
    await page.locator('#redact').click();
    assert.equal(await email.getAttribute('aria-pressed'), 'false', 'Refreshing re-enabled a disabled filter');
    await email.click();
    assert.equal(await email.getAttribute('aria-pressed'), 'true');
    await page.locator('#input').fill('');
    assert.equal(await page.locator('#output').innerText(), '');
    await page.locator('#input').fill('<img src=x onerror=alert(1)> alice@example.com');
    assert.equal(await page.locator('#output img').count(), 0);
    assert.ok((await page.locator('#output').innerText()).includes('<img'));
    await page.locator('#reset').click();
    assert.ok((await page.locator('#output').innerText()).includes('[PER]'));

    // The test freezes clock progression, not the application implementation.
    await page.clock.install();
    await page.locator('#speed-test').click();
    await page.clock.runFor(1200);
    assert.ok(Number((await page.locator('#speed-processed').innerText()).replaceAll(',', '')) > 0);
    assert.equal(await page.locator('#speed-docs').innerText(), '2,251.467');
    if (screenshotDir) {
      fs.mkdirSync(screenshotDir, { recursive: true });
      await page.locator('#speed-panel').screenshot({ path: path.join(screenshotDir, 'demo-running.png') });
    }
    await page.selectOption('#speed-profile', 't2');
    assert.equal(await page.locator('#speed-test').getAttribute('data-running'), 'false');
    assert.equal(await page.locator('#speed-processed').innerText(), '0');
    await page.clock.runFor(1500);
    assert.equal(await page.locator('#speed-processed').innerText(), '0', 'Old run overwrote the new workload');
    assert.equal(await page.locator('#speed-docs').innerText(), '333.457');
    await page.locator('#speed-test').click();
    await page.clock.runFor(1000);
    await page.locator('#speed-stop').click();
    const stopped = await page.locator('#speed-processed').innerText();
    await page.clock.runFor(2000);
    assert.equal(await page.locator('#speed-processed').innerText(), stopped);
    await page.locator('#speed-test').click();
    await page.clock.runFor(5100);
    assert.equal(await page.locator('#speed-tokens').innerText(), '3,334.57');
    assert.equal(await page.locator('#speed-test').getAttribute('data-running'), 'false');
    assert.ok((await page.locator('#speed-status').innerText()).includes('Replay complete'));

    await page.locator('.hotspot[data-component="ddr4"]').hover();
    assert.ok((await page.locator('#layer-title').innerText()).includes('External memory'));
    await page.locator('.layer[data-component="power"]').focus();
    assert.ok((await page.locator('#layer-title').innerText()).includes('Development power'));
    assert.equal(await page.locator('.power-truth').count(), 0);

    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      const measurements = await page.evaluate(() => {
        const canvas = document.querySelector('.hardware-canvas').getBoundingClientRect();
        const hot = document.querySelector('.hotspot[data-component="ddr4"]').getBoundingClientRect();
        const cards = [...document.querySelectorAll('.deploy-card')].map(e => e.getBoundingClientRect().toJSON());
        return {
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          hotspotX: (hot.x + hot.width / 2 - canvas.x) / canvas.width,
          hotspotY: (hot.y + hot.height / 2 - canvas.y) / canvas.height,
          cards
        };
      });
      assert.equal(measurements.overflow, false, `Overflow at ${width}px`);
      assert.ok(Math.abs(measurements.hotspotX - .777) < .005, `Hotspot X drift at ${width}px`);
      assert.ok(Math.abs(measurements.hotspotY - .41) < .005, `Hotspot Y drift at ${width}px`);
      if (width > 960) {
        assert.ok(Math.max(...measurements.cards.map(c => c.height)) - Math.min(...measurements.cards.map(c => c.height)) < 1);
        assert.ok(Math.max(...measurements.cards.map(c => c.y)) - Math.min(...measurements.cards.map(c => c.y)) < 1);
      }
      if (screenshotDir && [1440, 390].includes(width)) {
        for (const [selector, name] of [['.board-layout', 'hardware'], ['.deploy-grid', 'deployments']]) {
          await page.locator(selector).evaluate(element => {
            document.documentElement.style.scrollBehavior = 'auto';
            window.scrollTo(0, Math.max(0, window.scrollY + element.getBoundingClientRect().top - 95));
          });
          await page.locator(selector).screenshot({ path: path.join(screenshotDir, `${name}-${width}.png`) });
        }
      }
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#speed-test').click();
    await page.clock.runFor(5100);
    assert.equal(await page.locator('#speed-test').getAttribute('data-running'), 'false');
    for (const legal of ['imprint.html', 'privacy.html']) await page.goto(url + legal, { waitUntil: 'networkidle' });
    assert.deepEqual(errors, [], 'Browser errors');
    assert.deepEqual(external, [], 'Third-party requests');
    console.log('PASS browser: fresh editing, label filters, safe output, replay start/stop/switch/repeat, hover/focus, 5 viewport sizes, aligned hotspots/cards, reduced motion, zero external requests/errors');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
