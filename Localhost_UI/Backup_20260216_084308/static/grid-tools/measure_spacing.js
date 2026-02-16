#!/usr/bin/env node
// Measure spacing between consecutive bounding boxes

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

    await page.waitForSelector('.header', { timeout: 5000 });

    const spacings = await page.evaluate(() => {
      const gridOriginY = 24;
      const elements = [];

      // Collect all major elements in order
      [
        '.header',
        '.stats-grid',
        '.stat-card',
        '.search-container',
        '.campaigns-list',
        '.section-header',
        '.campaigns-grid',
        '.section-divider'
      ].forEach(selector => {
        const els = document.querySelectorAll(selector);
        els.forEach(el => {
          const rect = el.getBoundingClientRect();
          if (rect.height > 0) {
            elements.push({
              selector: selector,
              top: rect.top + window.scrollY,
              bottom: rect.top + window.scrollY + rect.height,
              height: rect.height
            });
          }
        });
      });

      // Sort by top position
      elements.sort((a, b) => a.top - b.top);

      // Calculate spacing between consecutive elements
      const spacings = [];
      for (let i = 1; i < elements.length; i++) {
        const prev = elements[i - 1];
        const curr = elements[i];

        const gap = curr.top - prev.bottom;

        // Only show if elements don't overlap and gap is reasonable
        if (gap >= 0 && gap < 200) {
          const delta = gap % 4;
          const snap = Math.min(delta, 4 - delta);
          spacings.push({
            from: prev.selector,
            to: curr.selector,
            gap: Math.round(gap),
            delta: Math.round(snap),
            status: snap === 0 ? '✓' : snap <= 1 ? '~' : '✗'
          });
        }
      }

      return spacings;
    });

    console.log('\n📏 SPACING ANALYSIS (gaps between bounding boxes)\n');
    console.log('='.repeat(80));
    console.log('Minimum allowed: 4px | Maximum: multiples of 4px (4, 8, 12, 16, 20, 24...)\n');

    spacings.forEach(s => {
      const emoji = s.status === '✓' ? '✓' : s.status === '~' ? '⚠' : '✗';
      console.log(
        `${emoji} ${s.from.padEnd(25)} → ${s.to.padEnd(25)} Gap: ${String(s.gap).padStart(3)}px  (Δ${s.delta}px)`
      );
    });

    console.log('\n' + '='.repeat(80));

    // Count issues
    const errors = spacings.filter(s => s.status === '✗').length;
    const warnings = spacings.filter(s => s.status === '~').length;
    const perfect = spacings.filter(s => s.status === '✓').length;

    console.log(`\n📊 Summary: ✓${perfect} ~${warnings} ✗${errors}`);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await browser.close();
  }
})();
