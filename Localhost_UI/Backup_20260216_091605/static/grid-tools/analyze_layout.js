#!/usr/bin/env node
// Analyze layout to find 4px offset source

const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    await page.goto('http://localhost:5001', {
      waitUntil: 'networkidle2',
      timeout: 10000
    });

    await page.waitForSelector('.campaign-card', { timeout: 5000 });

    const analysis = await page.evaluate(() => {
      const gridOriginY = 24;
      const result = [];

      // Analyze main layout containers
      const containers = [
        '.header',
        '.search-container',
        '.campaigns-list',
        '.section-header',
        '.section-divider',
        '.campaigns-grid',
        '.campaign-card',
        '.campaign-header-clickable',
        '.campaign-details-wrapper',
        '.campaign-details-container',
        '.campaign-file',
        '.campaign-controls',
        '.countdown-timer'
      ];

      containers.forEach(selector => {
        const els = document.querySelectorAll(selector);
        els.forEach((el, idx) => {
          const rect = el.getBoundingClientRect();
          const cs = window.getComputedStyle(el);
          const absTop = rect.top + window.scrollY;
          const relTop = absTop - gridOriginY;
          const delta = relTop % 8;
          const snap = Math.min(delta, 8 - delta);

          result.push({
            selector: `${selector}[${idx}]`,
            absTop: Math.round(absTop),
            relTop: Math.round(relTop),
            height: Math.round(rect.height),
            marginTop: parseFloat(cs.marginTop),
            marginBottom: parseFloat(cs.marginBottom),
            delta: Math.round(delta),
            snap: Math.round(snap),
            status: snap === 0 ? '✓' : snap <= 3 ? '~' : '✗'
          });
        });
      });

      return result.sort((a, b) => a.absTop - b.absTop);
    });

    console.log('\n📐 LAYOUT ANALYSIS (Y-axis)\n');
    console.log('='.repeat(80));

    analysis.forEach(item => {
      const emoji = item.status === '✓' ? '✓' : item.status === '~' ? '⚠' : '✗';
      console.log(
        `${emoji} ${item.selector.padEnd(30)} Y:${String(item.absTop).padStart(5)}px  ` +
        `H:${String(item.height).padStart(4)}px  ` +
        `Δ${String(item.snap).padStart(1)}px  ` +
        `margin:${item.marginTop}/${item.marginBottom}`
      );
    });

    console.log('='.repeat(80));

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await browser.close();
  }
})();
