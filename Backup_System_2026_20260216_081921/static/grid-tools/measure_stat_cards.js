#!/usr/bin/env node
const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:5001', { waitUntil: 'networkidle2' });
  
  const result = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.stat-card'));
    const gridOriginY = 24;
    
    const measurements = cards.map((card, idx) => {
      const rect = card.getBoundingClientRect();
      const top = rect.top + window.scrollY - gridOriginY;
      return {
        index: idx,
        top: Math.round(top),
        left: Math.round(rect.left),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        right: Math.round(rect.left + rect.width)
      };
    });
    
    // Calculate gaps
    const gaps = [];
    for (let i = 0; i < measurements.length - 1; i++) {
      const curr = measurements[i];
      const next = measurements[i + 1];
      
      // Horizontal gap (same row)
      if (Math.abs(curr.top - next.top) < 10) {
        const gap = next.left - curr.right;
        gaps.push({
          type: 'horizontal',
          from: i,
          to: i + 1,
          gap: gap,
          delta: gap % 4
        });
      }
      // Vertical gap (different rows)
      else if (curr.top < next.top) {
        const gap = next.top - (curr.top + curr.height);
        gaps.push({
          type: 'vertical',
          from: i,
          to: i + 1,
          gap: gap,
          delta: gap % 4
        });
      }
    }
    
    return { measurements, gaps };
  });
  
  console.log('\n📊 STAT-CARDS Grid Analysis (4px mode)\n');
  console.log('='.repeat(70));
  
  console.log('\nCard positions:');
  result.measurements.forEach(m => {
    console.log(`  Card ${m.index}: Y=${m.top}px (Δ${m.top % 4}px) H=${m.height}px (Δ${m.height % 4}px)`);
  });
  
  console.log('\nGaps between cards:');
  result.gaps.forEach(g => {
    const status = g.delta === 0 ? '✓' : '✗';
    console.log(`  ${status} ${g.type.padEnd(10)} gap [${g.from}→${g.to}]: ${g.gap}px (Δ${g.delta}px)`);
  });
  
  console.log('='.repeat(70));
  
  await browser.close();
})();
