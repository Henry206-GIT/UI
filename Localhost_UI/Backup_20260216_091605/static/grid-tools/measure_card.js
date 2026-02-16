#!/usr/bin/env node
// ============================================================
// Detailed Campaign Card Measurement
// ============================================================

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

    // Measure first closed campaign card
    const measurements = await page.evaluate(() => {
      const card = document.querySelector('.campaign-card:not(.is-open)');
      if (!card) return null;

      const cs = window.getComputedStyle(card);
      const rect = card.getBoundingClientRect();

      const header = card.querySelector('.campaign-header-clickable');
      const headerCs = header ? window.getComputedStyle(header) : null;
      const headerRect = header ? header.getBoundingClientRect() : null;

      const h3 = card.querySelector('h3');
      const h3Cs = h3 ? window.getComputedStyle(h3) : null;
      const h3Rect = h3 ? h3.getBoundingClientRect() : null;

      const statusBadge = card.querySelector('.status-badge');
      const badgeRect = statusBadge ? statusBadge.getBoundingClientRect() : null;

      return {
        card: {
          height: rect.height,
          paddingTop: parseFloat(cs.paddingTop),
          paddingBottom: parseFloat(cs.paddingBottom),
          borderTop: parseFloat(cs.borderTopWidth),
          borderBottom: parseFloat(cs.borderBottomWidth),
          outlineWidth: parseFloat(cs.outlineWidth),
          boxSizing: cs.boxSizing
        },
        header: headerRect ? {
          height: headerRect.height,
          paddingTop: parseFloat(headerCs.paddingTop),
          paddingBottom: parseFloat(headerCs.paddingBottom),
          marginTop: parseFloat(headerCs.marginTop),
          marginBottom: parseFloat(headerCs.marginBottom),
          gap: parseFloat(headerCs.gap)
        } : null,
        h3: h3Rect ? {
          height: h3Rect.height,
          lineHeight: parseFloat(h3Cs.lineHeight),
          fontSize: parseFloat(h3Cs.fontSize),
          marginTop: parseFloat(h3Cs.marginTop),
          marginBottom: parseFloat(h3Cs.marginBottom)
        } : null,
        statusBadge: badgeRect ? {
          height: badgeRect.height
        } : null
      };
    });

    console.log('\n📏 CAMPAIGN CARD MEASUREMENT (closed state)\n');
    console.log('='.repeat(60));

    if (measurements) {
      console.log('\n📦 .campaign-card');
      console.log(`   Total height: ${measurements.card.height}px`);
      console.log(`   Padding-top: ${measurements.card.paddingTop}px`);
      console.log(`   Padding-bottom: ${measurements.card.paddingBottom}px`);
      console.log(`   Border-top: ${measurements.card.borderTop}px`);
      console.log(`   Border-bottom: ${measurements.card.borderBottom}px`);
      console.log(`   Outline-width: ${measurements.card.outlineWidth}px (no layout impact)`);
      console.log(`   Box-sizing: ${measurements.card.boxSizing}`);

      if (measurements.header) {
        console.log('\n📋 .campaign-header-clickable');
        console.log(`   Height: ${measurements.header.height}px`);
        console.log(`   Padding-top: ${measurements.header.paddingTop}px`);
        console.log(`   Padding-bottom: ${measurements.header.paddingBottom}px`);
        console.log(`   Margin-top: ${measurements.header.marginTop}px`);
        console.log(`   Margin-bottom: ${measurements.header.marginBottom}px`);
        console.log(`   Gap: ${measurements.header.gap}px`);
      }

      if (measurements.h3) {
        console.log('\n✏️  h3');
        console.log(`   Height: ${measurements.h3.height}px`);
        console.log(`   Line-height: ${measurements.h3.lineHeight}px`);
        console.log(`   Font-size: ${measurements.h3.fontSize}px`);
        console.log(`   Margin-top: ${measurements.h3.marginTop}px`);
        console.log(`   Margin-bottom: ${measurements.h3.marginBottom}px`);
      }

      if (measurements.statusBadge) {
        console.log('\n🏷️  .status-badge');
        console.log(`   Height: ${measurements.statusBadge.height}px`);
      }

      console.log('\n' + '='.repeat(60));

      // Calculate expected total
      const { card, header } = measurements;
      const contentHeight = header ? header.height : 0;
      const expected = card.paddingTop + contentHeight + card.paddingBottom;

      console.log(`\n🧮 CALCULATION:`);
      console.log(`   ${card.paddingTop} (pad-top) + ${contentHeight} (header) + ${card.paddingBottom} (pad-bottom) = ${expected}px`);
      console.log(`   Actual: ${card.height}px`);
      console.log(`   Difference: ${card.height - expected}px`);

      const targetHeight = 120; // 15×8
      const correction = targetHeight - card.height;
      console.log(`\n🎯 TARGET: ${targetHeight}px (15×8)`);
      console.log(`   Need to add: ${correction}px`);

      if (correction > 0) {
        const newPadding = card.paddingTop + (correction / 2);
        console.log(`   Suggestion: padding: ${newPadding}px (split correction evenly)`);
      }
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await browser.close();
  }
})();
