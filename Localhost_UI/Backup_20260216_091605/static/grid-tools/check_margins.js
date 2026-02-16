#!/usr/bin/env node
const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:5001', { waitUntil: 'networkidle2' });
  await page.waitForSelector('.stats-grid');
  
  const margins = await page.evaluate(() => {
    const statsGrid = document.querySelector('.stats-grid');
    const search = document.querySelector('.search-container');
    const cs1 = window.getComputedStyle(statsGrid);
    const cs2 = window.getComputedStyle(search);
    return {
      statsGrid: {
        marginTop: cs1.marginTop,
        marginBottom: cs1.marginBottom
      },
      searchContainer: {
        marginTop: cs2.marginTop,
        marginBottom: cs2.marginBottom
      }
    };
  });
  
  console.log('\n.stats-grid margins:');
  console.log(`  margin-top: ${margins.statsGrid.marginTop}`);
  console.log(`  margin-bottom: ${margins.statsGrid.marginBottom}`);
  console.log('\n.search-container margins:');
  console.log(`  margin-top: ${margins.searchContainer.marginTop}`);
  console.log(`  margin-bottom: ${margins.searchContainer.marginBottom}`);
  
  await browser.close();
})();
