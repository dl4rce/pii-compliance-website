const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const siteRoot = process.env.SITE_ROOT ? path.resolve(process.env.SITE_ROOT) : root;
const basePath = '/pii-compliance-website/';
const screenshotDir = process.env.SCREENSHOT_DIR;
const mime = { '.pdf': 'application/pdf', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (!url.pathname.startsWith(basePath)) {
    response.writeHead(404).end();
    return;
  }
  const relative = decodeURIComponent(url.pathname.slice(basePath.length)) || 'index.html';
  const file = path.resolve(siteRoot, relative);
  if (!file.startsWith(siteRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
  response.end(fs.readFileSync(file));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}${basePath}`;
  const options = { headless: true, args: ['--enable-unsafe-swiftshader'] };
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
    await page.locator('.hardware-canvas.is-3d canvas').waitFor();

    for (const lang of ['en', 'de']) {
      if (lang === 'de') await page.locator('.language').click();
      await page.locator('#output mark').first().waitFor();
      await page.locator('.hardware-canvas.is-3d canvas').waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      assert.equal(await page.locator('#speed-docs').innerText(), '≈300');
      assert.equal(await page.locator('#page-sampling').isVisible(), false);
      assert.equal(await page.locator('#speed-scope').isVisible(), true);
      assert.doesNotMatch(await page.locator('#speed-panel').innerText(), /302[.,]58/);
      await page.locator('.benchmark-details summary').click();
      assert.match(await page.locator('.benchmark-details').innerText(), /302[.,]58/);
      await page.locator('.benchmark-details summary').click();
      for (const scenario of ['support', 'healthcare', 'legal']) {
        const id = scenario + (lang === 'de' ? '-de' : '');
        await page.locator(`[data-example="${id}"]`).click();
        assert.equal(await page.locator('#example').inputValue(), id);
        const text = await page.locator('#output').innerText();
        assert.ok(text.includes('[PER]') && text.includes('[EMAIL]') && !text.includes('@'));
        if (scenario === 'legal') assert.ok(text.includes('[ORG]') && text.includes('31'));
      }
      const contact = await page.locator('#pilot a[href^="mailto:"]').getAttribute('href');
      assert.ok(contact.startsWith('mailto:info@4rce.com?') && !contact.includes('example.org'));
      const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.brief-link').click()]);
      assert.equal(download.suggestedFilename(), `pii-filter-${lang}.pdf`);
      assert.equal(await download.failure(), null);
      if (lang === 'de') {
        await page.locator('.layer[data-component="ddr4"]').click();
        assert.match(await page.locator('#layer-title').innerText(), /Speicher/);
        await page.locator('#speed-test').click();
        await page.locator('#speed-stop').click();
        assert.match(await page.locator('#speed-status').innerText(), /Pausiert/);
        for (const width of [320, 390, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 1000 });
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `German overflow at ${width}`);
        }
      }
    }
    await page.locator('.language').click();
    await page.locator('#output mark').first().waitFor();
    await page.locator('.hardware-canvas.is-3d canvas').waitFor();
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

    await page.locator('#page-speed').fill('1');
    await page.locator('#page-output mark').first().waitFor();
    const sourcePage = await page.locator('#page-input').innerText();
    const maskedPage = await page.locator('#page-output').innerText();
    assert.ok(sourcePage.includes('Anna Weber'));
    assert.ok(maskedPage.includes('[PER]') && maskedPage.includes('[IBAN]'));
    for (const sensitive of ['Anna Weber', 'anna.weber.1001@example.com', '4111 1111 1111 1111']) {
      assert.ok(!maskedPage.includes(sensitive), `Curated page leaked ${sensitive}`);
    }
    assert.equal(await page.locator('#speed-profile').count(), 0, 'Technical workload menu remains');
    assert.equal(await page.locator('#speed-panel select').count(), 0);
    assert.equal(await page.locator('.benchmark-details').getAttribute('open'), null);
    await page.locator('.benchmark-details summary').click();
    assert.ok((await page.locator('.benchmark-details').innerText()).includes('structured-identifier detection'));
    await page.locator('.benchmark-details summary').click();
    await page.locator('#page-next').click();
    assert.ok((await page.locator('#page-reference').innerText()).includes('Care summary'));
    assert.equal(await page.locator('#speed-processed').innerText(), '0');
    assert.ok((await page.locator('#page-entities').innerText()).includes('/ 100'));
    const documentExamples = JSON.parse(fs.readFileSync(path.join(root, 'assets/document-examples.json'), 'utf8'));
    const seenReferences = new Set();
    const firstReference = await page.locator('#page-reference').innerText();
    for (let i = 0; i < documentExamples.length; i++) {
      const reference = await page.locator('#page-reference').innerText();
      assert.ok(!seenReferences.has(reference), 'Document repeated before completing the corpus');
      seenReferences.add(reference);
      const current = documentExamples.find(doc => doc.reference === reference);
      const output = await page.locator('#page-output').innerText();
      for (const span of current.spans) assert.ok(!output.includes(span.text), `Page ${current.id} leaked a curated span`);
      if (screenshotDir && current.id === 'rechnung-1') {
        fs.mkdirSync(screenshotDir, { recursive: true });
        await page.locator('.document-stage').screenshot({ path: path.join(screenshotDir, 'german-page-example.png') });
      }
      await page.locator('#page-next').click();
    }
    assert.equal(seenReferences.size, 100);
    assert.equal(await page.locator('#page-reference').innerText(), firstReference, 'Corpus wraparound lost its place');
    assert.equal(await page.locator('#speed-processed').innerText(), '0', 'Manual inspection altered replay count');

    // The test freezes clock progression, not the application implementation.
    await page.clock.install({ time: new Date('2026-12-09T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-09T00:00:01Z'));
    await page.locator('#page-recorded-rate').click();
    assert.equal(await page.locator('#document-pages').isVisible(), false, 'High-speed preview still shows readable pages');
    assert.equal(await page.locator('#throughput-stream').isVisible(), true);
    await page.locator('#speed-test').click();
    assert.equal(await page.locator('#document-visual').getAttribute('data-speed-mode'), 'stream');
    const flowing = await page.locator('.stream-lane i').first().evaluate(element => getComputedStyle(element).animationPlayState);
    assert.equal(flowing, 'running');
    const initialFlowDuration = await page.locator('.stream-lane i').first().evaluate(element => parseFloat(getComputedStyle(element).animationDuration));
    await page.clock.runFor(1200);
    const countValue = async () => Number((await page.locator('#speed-processed').innerText()).replaceAll(',', ''));
    assert.equal(await page.locator('#speed-docs').innerText(), '≈300');
    assert.equal(await countValue(), 360);
    await page.locator('#page-speed').fill('0');
    assert.equal(await page.locator('#speed-test').getAttribute('data-running'), 'false');
    assert.equal(await page.locator('#page-speed-value').innerText(), 'Paused');
    assert.equal(await page.locator('#document-pages').isVisible(), true);
    assert.equal(await page.locator('#throughput-stream').isVisible(), false);
    const beforePause = await page.locator('#page-reference').innerText();
    const pausedCount = await countValue();
    await page.clock.runFor(1800);
    assert.equal(await page.locator('#page-reference').innerText(), beforePause);
    assert.equal(await countValue(), pausedCount);
    await page.locator('#page-speed').fill('1');
    assert.equal(await page.locator('#speed-selected').innerText(), '1');
    await page.locator('#speed-test').click();
    assert.equal(await page.locator('#document-visual').getAttribute('data-speed-mode'), 'readable');
    assert.equal(await page.locator('.a4-paper').first().evaluate(element => getComputedStyle(element).filter), 'none');
    await page.clock.runFor(1100);
    assert.equal(await countValue(), pausedCount + 1);
    assert.equal(await page.locator('#speed-docs').innerText(), '≈300', 'Slider altered recorded reference');
    await page.locator('#page-speed').focus();
    await page.keyboard.press('End');
    assert.equal(await page.locator('#page-speed').inputValue(), '1000');
    assert.equal(await page.locator('#speed-selected').innerText(), '3,000');
    assert.ok((await page.locator('#page-sampling').innerText()).includes('Above the board reference'));
    assert.equal(await page.locator('#document-pages').isVisible(), false);
    assert.equal(await page.locator('#stream-rate').innerText(), '3,000');
    const fastFlowDuration = await page.locator('.stream-lane i').first().evaluate(element => parseFloat(getComputedStyle(element).animationDuration));
    assert.ok(fastFlowDuration < initialFlowDuration, 'Stream did not accelerate with the slider');
    const highStart = await countValue();
    await page.clock.runFor(1000);
    await page.locator('#speed-stop').click();
    assert.ok(Math.abs((await countValue()) - highStart - 3000) <= 1, `High-speed count mismatch: start ${highStart}, end ${await countValue()}`);
    assert.equal(await page.locator('#document-pages').isVisible(), true, 'Pause did not restore inspection pages');
    await page.locator('#page-recorded-rate').click();
    assert.equal(await page.locator('#speed-selected').innerText(), '300');
    assert.equal(await page.locator('#speed-docs').innerText(), '≈300');
    await page.locator('#page-speed').fill('294');
    const mediumRate = Number((await page.locator('#speed-selected').innerText()).replaceAll(',', ''));
    const mediumStart = await countValue();
    await page.locator('#speed-test').click();
    assert.equal(await page.locator('#document-visual').getAttribute('data-speed-mode'), 'rushing');
    const rushFilter = await page.locator('.a4-paper').first().evaluate(element => getComputedStyle(element).filter);
    assert.ok(rushFilter.includes('blur(') && rushFilter !== 'blur(0px)', 'Medium speed did not blur rushing pages');
    await page.clock.runFor(1000);
    await page.locator('#speed-stop').click();
    assert.ok(Math.abs((await countValue()) - mediumStart - mediumRate) < 2);
    assert.equal(await page.locator('#speed-docs').innerText(), '≈300');
    await page.locator('#page-recorded-rate').click();
    await page.locator('#speed-test').click();
    await page.clock.runFor(5100);
    assert.equal(await page.locator('#speed-test').getAttribute('data-running'), 'false');
    assert.ok((await page.locator('#speed-status').innerText()).includes('Replay complete'));
    const completedReference = await page.locator('#page-reference').innerText();
    await page.locator('#page-speed').fill('1');
    assert.equal(await page.locator('#page-reference').innerText(), completedReference, 'Replay reset jumped back to the first sample');
    assert.equal(await countValue(), 0, 'Completed-run count survived a new speed setting');
    await page.locator('#speed-test').click();
    await page.clock.runFor(5100);
    assert.equal(await countValue(), 5, 'One document/s did not produce five documents over five seconds');
    if (screenshotDir) {
      fs.mkdirSync(screenshotDir, { recursive: true });
      await page.locator('.speed-controls').screenshot({ path: path.join(screenshotDir, 'simplified-demo-controls.png') });
    }

    await page.locator('.layer[data-component="ddr4"]').click();
    assert.ok((await page.locator('#layer-title').innerText()).includes('External memory'));
    assert.equal(await page.locator('.board-marker[data-component="ddr4"]').getAttribute('aria-pressed'), 'true');
    await page.locator('[data-board-view="top"]').click();
    await page.clock.runFor(100);
    assert.equal(await page.locator('[data-board-view="top"]').getAttribute('aria-pressed'), 'true');
    if (screenshotDir) await page.locator('.board-stage').screenshot({ path: path.join(screenshotDir, 'board-top.png') });
    const topMarker = await page.locator('.board-marker[data-component="ddr4"]').evaluate(element => ({ left: element.style.left, top: element.style.top }));
    await page.locator('[data-board-view="perspective"]').click();
    await page.clock.runFor(100);
    const assembledMarker = await page.locator('.board-marker[data-component="ddr4"]').evaluate(element => ({ left: element.style.left, top: element.style.top }));
    assert.notDeepEqual(assembledMarker, topMarker, '3D/top controls did not change projection');
    await page.locator('#board-explode').fill('100');
    await page.clock.runFor(1200);
    assert.equal(await page.locator('#board-explode-value').innerText(), '100% separated');
    const explodedMarker = await page.locator('.board-marker[data-component="ddr4"]').evaluate(element => ({ left: element.style.left, top: element.style.top }));
    assert.notDeepEqual(explodedMarker, assembledMarker, 'Explode control did not move components');
    if (screenshotDir) await page.locator('.board-stage').screenshot({ path: path.join(screenshotDir, 'board-exploded.png') });
    await page.locator('#board-explode').fill('0');
    await page.clock.runFor(1200);
    const keyboardMarker = await page.locator('.board-marker[data-component="ddr4"]').evaluate(element => ({ left: element.style.left, top: element.style.top }));
    await page.locator('#board-viewer canvas').focus();
    await page.keyboard.press('ArrowRight');
    await page.clock.runFor(100);
    assert.notDeepEqual(await page.locator('.board-marker[data-component="ddr4"]').evaluate(element => ({ left: element.style.left, top: element.style.top })), keyboardMarker, 'Keyboard rotation did not update projection');
    await page.locator('[data-board-view="perspective"]').click();
    await page.clock.runFor(100);
    await page.locator('.layer[data-component="power"]').focus();
    assert.ok((await page.locator('#layer-title').innerText()).includes('Development power'));
    assert.equal(await page.locator('.power-truth').count(), 0);

    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.clock.runFor(200);
      const measurements = await page.evaluate(() => {
        const canvas = document.querySelector('.hardware-canvas').getBoundingClientRect();
        const viewer = document.querySelector('#board-viewer').getBoundingClientRect();
        const cards = [...document.querySelectorAll('.deploy-card')].map(e => e.getBoundingClientRect().toJSON());
        const papers = [...document.querySelectorAll('.a4-paper')].map(e => {
          const box = e.getBoundingClientRect();
          return { x: box.x, y: box.y, width: box.width, height: box.height, scrollWidth: e.scrollWidth, clientWidth: e.clientWidth };
        });
        return {
          papers,
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          viewerWidth: viewer.width,
          canvasWidth: canvas.width,
          cards
        };
      });
      assert.equal(measurements.overflow, false, `Overflow at ${width}px`);
      const [original, redacted] = measurements.papers;
      assert.ok(original.x < redacted.x && Math.abs(original.y - redacted.y) < 1, `Pages not side by side at ${width}px`);
      assert.ok(Math.abs(original.height - redacted.height) < 1, `Unequal pages at ${width}px`);
      assert.ok(measurements.papers.every(p => p.scrollWidth <= p.clientWidth + 1), `Paper horizontal overflow at ${width}px`);
      if (width > 720) assert.ok(Math.abs(original.width / original.height - 210 / 297) < .005, `A4 aspect ratio lost at ${width}px`);
      assert.ok(Math.abs(measurements.viewerWidth - measurements.canvasWidth) < 1, `3D viewer drift at ${width}px`);
      if (width > 960) {
        assert.ok(Math.max(...measurements.cards.map(c => c.height)) - Math.min(...measurements.cards.map(c => c.height)) < 1);
        assert.ok(Math.max(...measurements.cards.map(c => c.y)) - Math.min(...measurements.cards.map(c => c.y)) < 1);
      }
      await page.locator('#page-speed').fill('1000');
      assert.equal(await page.locator('#document-pages').isVisible(), false);
      assert.equal(await page.locator('#throughput-stream').isVisible(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `Stream overflow at ${width}px`);
      if (screenshotDir && [1440, 390].includes(width)) {
        await page.locator('#throughput-stream').screenshot({ path: path.join(screenshotDir, `fast-stream-${width}.png`) });
      }
      await page.locator('#page-next').click();
      assert.equal(await page.locator('#document-pages').isVisible(), true);
      if (screenshotDir && [1440, 390].includes(width)) {
        for (const [selector, name] of [['.document-stage', 'document-pages'], ['.board-layout', 'hardware'], ['.deploy-grid', 'deployments']]) {
          await page.locator(selector).evaluate(element => {
            document.documentElement.style.scrollBehavior = 'auto';
            window.scrollTo(0, Math.max(0, window.scrollY + element.getBoundingClientRect().top - 95));
          });
          await page.clock.runFor(200);
          await page.locator(selector).screenshot({ path: path.join(screenshotDir, `${name}-${width}.png`) });
        }
      }
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#speed-test').click();
    assert.equal(await page.locator('#throughput-stream').isVisible(), true);
    assert.equal(await page.locator('.stream-lane i').first().evaluate(element => getComputedStyle(element).animationName), 'none');
    await page.locator('#speed-stop').click();
    await page.locator('#page-speed').fill('294');
    await page.locator('#speed-test').click();
    const reducedPage = await page.locator('.a4-paper').first().evaluate(element => ({ filter: getComputedStyle(element).filter, animation: getComputedStyle(element).animationName }));
    assert.deepEqual(reducedPage, { filter: 'none', animation: 'none' });
    await page.locator('#board-explode').fill('100');
    await page.clock.runFor(100);
    assert.equal(await page.locator('#board-explode-value').innerText(), '100% separated');
    await page.locator('#board-explode').fill('0');
    await page.clock.runFor(5100);
    assert.equal(await page.locator('#speed-test').getAttribute('data-running'), 'false');
    await page.locator('#board-viewer canvas').evaluate(canvas => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
    assert.equal(await page.locator('.hardware-canvas > img').isVisible(), true);
    assert.equal(await page.locator('#board-3d-controls').isVisible(), false);
    const fallback = await browser.newPage();
    await fallback.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return type.startsWith('webgl') ? null : original.call(this, type, ...args);
      };
    });
    await fallback.goto(url, { waitUntil: 'networkidle' });
    assert.equal(await fallback.locator('#board-3d-controls').isVisible(), false);
    assert.equal(await fallback.locator('.hardware-canvas > img').isVisible(), true);
    await fallback.locator('.hotspot[data-component="ddr4"]').click();
    assert.ok((await fallback.locator('#layer-title').innerText()).includes('External memory'));
    await fallback.close();
    for (const legal of ['imprint.html', 'privacy.html']) await page.goto(url + legal, { waitUntil: 'networkidle' });
    assert.deepEqual(errors, [], 'Browser errors');
    assert.deepEqual(external, [], 'Third-party requests');
    console.log('PASS browser: local editing/redaction, single-reference log replay, A4/stream speed modes, real 3D top/rotation/explode/selection, responsive geometry, WebGL unavailable/context-loss fallbacks, reduced motion, zero external requests/errors');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
