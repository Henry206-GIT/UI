#!/usr/bin/env node
const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:5001', { waitUntil: 'networkidle2' });
  
  const m = await page.evaluate(() => {
    const statsGrid = document.querySelector('.stats-grid');
    const sectionTitle = document.querySelector('.section-title');
    const searchContainer = document.querySelector('.search-container');
    
    const r1 = statsGrid.getBoundingClientRect();
    const r2 = sectionTitle.getBoundingClientRect();
    const r3 = searchContainer.getBoundingClientRect();
    
    const cs2 = window.getComputedStyle(sectionTitle);
    
    return {
      statsGridBottom: Math.round(r1.bottom),
      sectionTitleTop: Math.round(r2.top),
      sectionTitleHeight: Math.round(r2.height),
      sectionTitleBottom: Math.round(r2.bottom),
      sectionTitleMarginBottom: cs2.marginBottom,
      searchContainerTop: Math.round(r3.top),
      gap1: Math.round(r2.top - r1.bottom),
      gap2: Math.round(r3.top - r2.bottom)
    };
  });
  
  console.log(`\nstats-grid ends at: ${m.statsGridBottom}px`);
  console.log(`  ↓ GAP: ${m.gap1}px (Δ${m.gap1 % 4}px) ${m.gap1 % 4 === 0 ? '✓' : '✗'}`);
  console.log(`section-title at: ${m.sectionTitleTop}px (height: ${m.sectionTitleHeight}px)`);
  console.log(`  margin-bottom: ${m.sectionTitleMarginBottom}`);
  console.log(`section-title ends at: ${m.sectionTitleBottom}px`);
  console.log(`  ↓ GAP: ${m.gap2}px (Δ${m.gap2 % 4}px) ${m.gap2 % 4 === 0 ? '✓' : '✗'}`);
  console.log(`search-container at: ${m.searchContainerTop}px`);
  console.log(`\nTotal gap (stats → search): ${m.gap1 + m.sectionTitleHeight + m.gap2}px`);
  
  await browser.close();
})();
