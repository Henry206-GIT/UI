#!/usr/bin/env node
const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    await page.goto('http://localhost:5001', { waitUntil: 'networkidle2', timeout: 10000 });
    await page.waitForSelector('.countdown-timer', { timeout: 5000 });

    const result = await page.evaluate(() => {
      const gridOriginY = 24;
      const timer = document.querySelector('.countdown-timer');
      if (!timer) return null;

      const timerRect = timer.getBoundingClientRect();
      const timerTop = timerRect.top + window.scrollY - gridOriginY;

      // Find parent card
      const card = timer.closest('.campaign-card');
      const cardRect = card.getBoundingClientRect();
      const cardTop = cardRect.top + window.scrollY - gridOriginY;

      // Find campaign-controls parent
      const controls = timer.closest('.campaign-controls');
      const controlsCs = controls ? window.getComputedStyle(controls) : null;
      const controlsRect = controls ? controls.getBoundingClientRect() : null;
      const controlsTop = controlsRect ? (controlsRect.top + window.scrollY - gridOriginY) : null;

      return {
        cardIsOpen: card.classList.contains('is-open'),
        cardTop: Math.round(cardTop),
        cardHeight: Math.round(cardRect.height),
        controlsTop: controlsTop ? Math.round(controlsTop) : null,
        controlsPaddingTop: controlsCs ? parseFloat(controlsCs.paddingTop) : null,
        controlsBorderTop: controlsCs ? parseFloat(controlsCs.borderTopWidth) : null,
        timerTop: Math.round(timerTop),
        timerHeight: Math.round(timerRect.height)
      };
    });

    if (!result) {
      console.log('No countdown-timer found');
      return;
    }

    console.log('\n⏱️  COUNTDOWN-TIMER DEBUG\n');
    console.log('='.repeat(60));
    console.log(`Card status: ${result.cardIsOpen ? 'OPEN' : 'CLOSED'}`);
    console.log(`Card top: ${result.cardTop}px (Δ${result.cardTop % 8}px)`);
    console.log(`Card height: ${result.cardHeight}px`);
    console.log(`\nControls top: ${result.controlsTop}px (Δ${result.controlsTop % 8}px)`);
    console.log(`Controls padding-top: ${result.controlsPaddingTop}px`);
    console.log(`Controls border-top: ${result.controlsBorderTop}px`);
    console.log(`\nTimer top: ${result.timerTop}px (Δ${result.timerTop % 8}px) ← ${result.timerTop % 8 === 0 ? '✓' : '✗'}`);
    console.log(`Timer height: ${result.timerHeight}px`);

    if (result.controlsTop !== null) {
      const controlsContentStart = result.controlsTop + result.controlsPaddingTop + result.controlsBorderTop;
      console.log(`\nControls content starts at: ${Math.round(controlsContentStart)}px (Δ${Math.round(controlsContentStart) % 8}px)`);
    }
    console.log('='.repeat(60));

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await browser.close();
  }
})();
