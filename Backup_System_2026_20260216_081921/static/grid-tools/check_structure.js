#!/usr/bin/env node
const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:5001', { waitUntil: 'networkidle2' });
  
  const structure = await page.evaluate(() => {
    const statsGrid = document.querySelector('.stats-grid');
    const search = document.querySelector('.search-container');
    
    // Find parent hierarchy
    let current = statsGrid;
    const statsParents = [];
    while (current && current !== document.body) {
      statsParents.push({
        tag: current.tagName,
        classes: Array.from(current.classList).join(' '),
        margin: window.getComputedStyle(current).marginBottom
      });
      current = current.parentElement;
    }
    
    return { statsParents };
  });
  
  console.log('\n.stats-grid parent hierarchy:');
  structure.statsParents.forEach((p, i) => {
    console.log(`  ${i}. <${p.tag.toLowerCase()}${p.classes ? ' class="' + p.classes + '"' : ''}> margin-bottom: ${p.margin}`);
  });
  
  await browser.close();
})();
