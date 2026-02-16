#!/usr/bin/env node
// Measure inner campaign card layout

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

    // Click to open a campaign card
    await page.waitForSelector('.campaign-card', { timeout: 5000 });
    await new Promise(resolve => setTimeout(resolve, 1000));

    const measurements = await page.evaluate(() => {
      const gridOriginY = 24;

      // Find first closedcard with a countdown-timer
      const cards = Array.from(document.querySelectorAll('.campaign-card:not(.is-open)'));
      const cardWithTimer = cards.find(c => c.querySelector('.countdown-timer'));

      if (!cardWithTimer) return null;

      const card = cardWithTimer;
      const cardRect = card.getBoundingClientRect();
      const cardTop = cardRect.top + window.scrollY - gridOriginY;

      const header = card.querySelector('.campaign-header-clickable');
      const headerRect = header ? header.getBoundingClientRect() : null;
      const headerTop = headerRect ? (headerRect.top + window.scrollY - gridOriginY) : null;

      const controls = card.querySelector('.campaign-controls');
      const controlsRect = controls ? controls.getBoundingClientRect() : null;
      const controlsTop = controlsRect ? (controlsRect.top + window.scrollY - gridOriginY) : null;
      const controlsCs = controls ? window.getComputedStyle(controls) : null;

      const timer = card.querySelector('.countdown-timer');
      const timerRect = timer ? timer.getBoundingClientRect() : null;
      const timerTop = timerRect ? (timerRect.top + window.scrollY - gridOriginY) : null;
      const timerCs = timer ? window.getComputedStyle(timer) : null;

      return {
        card: {
          top: Math.round(cardTop),
          height: Math.round(cardRect.height),
          paddingTop: parseFloat(window.getComputedStyle(card).paddingTop),
          paddingBottom: parseFloat(window.getComputedStyle(card).paddingBottom)
        },
        header: headerRect ? {
          top: Math.round(headerTop),
          height: Math.round(headerRect.height)
        } : null,
        controls: controlsRect ? {
          top: Math.round(controlsTop),
          height: Math.round(controlsRect.height),
          gap: parseFloat(controlsCs.gap),
          marginTop: parseFloat(controlsCs.marginTop),
          marginBottom: parseFloat(controlsCs.marginBottom)
        } : null,
        timer: timerRect ? {
          top: Math.round(timerTop),
          height: Math.round(timerRect.height),
          marginTop: parseFloat(timerCs.marginTop),
          marginBottom: parseFloat(timerCs.marginBottom)
        } : null
      };
    });

    if (!measurements) {
      console.log('No campaign card with timer found');
      return;
    }

    console.log('\n📦 INNER CARD LAYOUT ANALYSIS\n');
    console.log('='.repeat(60));

    console.log(`\n.campaign-card`);
    console.log(`  Top (rel to grid): ${measurements.card.top}px (Δ${measurements.card.top % 8}px)`);
    console.log(`  Height: ${measurements.card.height}px`);
    console.log(`  Padding: ${measurements.card.paddingTop}px / ${measurements.card.paddingBottom}px`);

    if (measurements.header) {
      console.log(`\n.campaign-header-clickable`);
      console.log(`  Top (rel): ${measurements.header.top}px (Δ${measurements.header.top % 8}px)`);
      console.log(`  Height: ${measurements.header.height}px`);
      const headerEnd = measurements.header.top + measurements.header.height;
      console.log(`  End: ${headerEnd}px (Δ${headerEnd % 8}px)`);
    }

    if (measurements.controls) {
      console.log(`\n.campaign-controls`);
      console.log(`  Top (rel): ${measurements.controls.top}px (Δ${measurements.controls.top % 8}px)`);
      console.log(`  Height: ${measurements.controls.height}px`);
      console.log(`  Gap: ${measurements.controls.gap}px`);
      console.log(`  Margin: ${measurements.controls.marginTop}px / ${measurements.controls.marginBottom}px`);

      if (measurements.header) {
        const headerEnd = measurements.header.top + measurements.header.height;
        const spacing = measurements.controls.top - headerEnd;
        console.log(`  Spacing from header: ${spacing}px (Δ${spacing % 8}px)`);
      }
    }

    if (measurements.timer) {
      console.log(`\n.countdown-timer`);
      console.log(`  Top (rel): ${measurements.timer.top}px (Δ${measurements.timer.top % 8}px) ← PROBLEM`);
      console.log(`  Height: ${measurements.timer.height}px`);
      console.log(`  Margin: ${measurements.timer.marginTop}px / ${measurements.timer.marginBottom}px`);

      if (measurements.controls) {
        const controlsEnd = measurements.controls.top + measurements.controls.height;
        const spacing = measurements.timer.top - controlsEnd;
        console.log(`  Spacing from controls: ${spacing}px (Δ${spacing % 8}px)`);
      }
    }

    console.log('\n' + '='.repeat(60));

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await browser.close();
  }
})();
