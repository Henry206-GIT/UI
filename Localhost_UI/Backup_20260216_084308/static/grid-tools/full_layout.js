#!/usr/bin/env node
const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  await page.goto('http://localhost:5001', { waitUntil: 'networkidle2' });
  
  const layout = await page.evaluate(() => {
    const gridOrigin = 24;
    const elements = [
      { name: 'header', el: document.querySelector('.header') },
      { name: 'stats-grid', el: document.querySelector('.stats-grid') },
      { name: 'campaigns-section', el: document.querySelector('.campaigns-section') },
      { name: 'section-title', el: document.querySelector('.section-title') },
      { name: 'search-container', el: document.querySelector('.search-container') }
    ];
    
    return elements.map(({ name, el }) => {
      const rect = el.getBoundingClientRect();
      const cs = window.getComputedStyle(el);
      const top = rect.top + window.scrollY - gridOrigin;
      return {
        name,
        top: Math.round(top),
        height: Math.round(rect.height),
        bottom: Math.round(top + rect.height),
        marginTop: parseFloat(cs.marginTop),
        marginBottom: parseFloat(cs.marginBottom)
      };
    });
  });
  
  console.log('\n📐 FULL LAYOUT (relative to grid origin 24px)\n');
  console.log('='.repeat(70));
  
  for (let i = 0; i < layout.length; i++) {
    const el = layout[i];
    console.log(`\n${el.name}:`);
    console.log(`  Y: ${el.top}px → ${el.bottom}px (height: ${el.height}px)`);
    console.log(`  margin-top: ${el.marginTop}px, margin-bottom: ${el.marginBottom}px`);
    
    if (i < layout.length - 1) {
      const next = layout[i + 1];
      const gap = next.top - el.bottom;
      console.log(`  ↓ GAP to ${next.name}: ${gap}px (Δ${gap % 4}px) ${gap % 4 === 0 ? '✓' : '✗'}`);
    }
  }
  
  console.log('\n' + '='.repeat(70));
  
  await browser.close();
})();
