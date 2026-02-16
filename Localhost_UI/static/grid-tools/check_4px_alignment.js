#!/usr/bin/env node
const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:5001', { waitUntil: 'networkidle2' });
  
  const variables = await page.evaluate(() => {
    const root = document.documentElement;
    const cs = window.getComputedStyle(root);
    
    const vars = [
      '--space-1', '--space-2', '--space-3', '--space-4', '--space-5', '--space-6', '--space-8', '--space-12',
      '--radius-sm', '--radius-md', '--radius-lg'
    ];
    
    return vars.map(v => ({
      name: v,
      value: cs.getPropertyValue(v).trim(),
      px: parseFloat(cs.getPropertyValue(v))
    }));
  });
  
  console.log('\n🔍 CSS VARIABLES - 4px Alignment Check\n');
  console.log('='.repeat(60));
  
  variables.forEach(v => {
    const delta = v.px % 4;
    const status = delta === 0 ? '✓' : '✗';
    console.log(`${status} ${v.name.padEnd(15)} = ${String(v.value).padEnd(10)} (${v.px}px, Δ${delta}px)`);
  });
  
  console.log('='.repeat(60));
  
  await browser.close();
})();
