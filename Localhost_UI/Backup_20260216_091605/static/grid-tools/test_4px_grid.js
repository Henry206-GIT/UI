#!/usr/bin/env node
// Test with 4px grid mode

const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  // Capture console
  page.on('console', msg => {
    const text = msg.text();
    if (text.includes('Grid Snap') || text.includes('Auto-Grid')) {
      console.log(`  📋 ${text}`);
    }
  });

  try {
    console.log('\n🧪 Testing with 4px Grid Mode\n');
    console.log('='.repeat(70));

    await page.goto('http://localhost:5001', {
      waitUntil: 'networkidle2',
      timeout: 10000
    });

    await page.waitForSelector('.header', { timeout: 5000 });
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Click Grid button
    console.log('\n🎯 Activating Grid Visualizer...');
    const gridBtn = await page.$('#gridDebugBtn');
    if (gridBtn) {
      await gridBtn.click();
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    // Switch to 4px mode
    console.log('🎯 Switching to 4px grid mode...\n');
    const btn4px = await page.$('button[data-grid-px="4"]');
    if (btn4px) {
      await btn4px.click();
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    // Click snap check
    console.log('🎯 Running snap check...\n');
    const snapBtn = await page.$('#snapCheckBtn');
    if (snapBtn) {
      await snapBtn.click();
      await new Promise(resolve => setTimeout(resolve, 1500));
    }

    // Get summary
    const summary = await page.evaluate(() => {
      const stats = document.getElementById('gridSnapStats');
      return stats ? stats.textContent : null;
    });

    console.log('='.repeat(70));
    console.log(`\n📊 4px Grid Mode Result: ${summary || 'N/A'}`);

    // Take screenshot
    const screenshotPath = '/tmp/grid_4px_mode.png';
    await page.screenshot({
      path: screenshotPath,
      fullPage: true
    });
    console.log(`📸 Screenshot: ${screenshotPath}\n`);

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  } finally {
    await browser.close();
  }
})();
