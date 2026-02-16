#!/usr/bin/env node
const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:5001', { waitUntil: 'networkidle2' });
  
  const result = await page.evaluate(() => {
    const statsGrid = document.querySelector('.stats-grid');
    const campaignsSection = document.querySelector('.campaigns-section');
    
    // Find common parent
    let parent1 = statsGrid.parentElement;
    let parent2 = campaignsSection.parentElement;
    
    const getPath = (el) => {
      const path = [];
      let current = el;
      while (current && current !== document.body) {
        path.push({
          tag: current.tagName.toLowerCase(),
          classes: Array.from(current.classList).join(' ') || '(none)',
          id: current.id || '(none)'
        });
        current = current.parentElement;
      }
      return path;
    };
    
    return {
      statsGridParents: getPath(statsGrid),
      campaignsSectionParents: getPath(campaignsSection)
    };
  });
  
  console.log('\n.stats-grid parents:');
  result.statsGridParents.forEach((p, i) => {
    console.log(`  ${i}. <${p.tag}> class="${p.classes}" id="${p.id}"`);
  });
  
  console.log('\n.campaigns-section parents:');
  result.campaignsSectionParents.forEach((p, i) => {
    console.log(`  ${i}. <${p.tag}> class="${p.classes}" id="${p.id}"`);
  });
  
  await browser.close();
})();
