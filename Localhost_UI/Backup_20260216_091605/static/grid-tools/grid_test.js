#!/usr/bin/env node
// ============================================================
// Automated Grid Snap Check with Puppeteer
// Renders the page, clicks Grid + Snap, and captures console
// ============================================================

const puppeteer = require('puppeteer');

(async () => {
  console.log('🚀 Starting automated grid check...\n');

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  // Capture all console messages
  const consoleLogs = [];
  page.on('console', msg => {
    const type = msg.type();
    const text = msg.text();
    consoleLogs.push({ type, text });

    // Print to stdout in real-time
    const prefix = {
      'log': '  ',
      'info': 'ℹ️ ',
      'warn': '⚠️ ',
      'error': '❌'
    }[type] || '  ';
    console.log(`${prefix}${text}`);
  });

  try {
    // Navigate to localhost
    console.log('📄 Loading http://localhost:5001...\n');
    await page.goto('http://localhost:5001', {
      waitUntil: 'networkidle2',
      timeout: 10000
    });

    // Wait for page to be fully rendered
    await page.waitForSelector('.header', { timeout: 5000 });
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Click Grid Debug Button
    console.log('\n🎯 Clicking Grid button...\n');
    const gridBtn = await page.$('#gridDebugBtn');
    if (gridBtn) {
      await gridBtn.click();
      await new Promise(resolve => setTimeout(resolve, 500));
    } else {
      throw new Error('Grid button not found');
    }

    // Click Snap Check Button
    console.log('🎯 Clicking Snap button...\n');
    const snapBtn = await page.$('#snapCheckBtn');
    if (snapBtn) {
      await snapBtn.click();
      await new Promise(resolve => setTimeout(resolve, 1500)); // Wait for snap check to complete
    } else {
      throw new Error('Snap button not found');
    }

    // Take screenshot
    const screenshotPath = '/tmp/grid_snap_check.png';
    await page.screenshot({
      path: screenshotPath,
      fullPage: true
    });
    console.log(`\n📸 Screenshot saved: ${screenshotPath}`);

    // Summary from last console log
    const summaryLog = consoleLogs.find(log => log.text.includes('Summary:'));
    if (summaryLog) {
      console.log(`\n${'='.repeat(60)}`);
      console.log(`📊 ${summaryLog.text}`);
      console.log('='.repeat(60));
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  } finally {
    await browser.close();
    console.log('\n✅ Browser closed.');
  }
})();
