#!/usr/bin/env node
const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:5001', { waitUntil: 'networkidle2' });
  
  const m = await page.evaluate(() => {
    const campaignsSection = document.querySelector('.campaigns-section');
    const sectionTitle = document.querySelector('.section-title');
    
    const cs1 = window.getComputedStyle(campaignsSection);
    const cs2 = window.getComputedStyle(sectionTitle);
    
    return {
      campaignsSection: {
        marginTop: cs1.marginTop,
        paddingTop: cs1.paddingTop
      },
      sectionTitle: {
        marginTop: cs2.marginTop,
        marginBottom: cs2.marginBottom
      }
    };
  });
  
  console.log('\n.campaigns-section:');
  console.log(`  margin-top: ${m.campaignsSection.marginTop}`);
  console.log(`  padding-top: ${m.campaignsSection.paddingTop}`);
  console.log('\n.section-title:');
  console.log(`  margin-top: ${m.sectionTitle.marginTop}`);
  console.log(`  margin-bottom: ${m.sectionTitle.marginBottom}`);
  
  const totalGap = parseFloat(m.campaignsSection.marginTop) + 
                   parseFloat(m.campaignsSection.paddingTop) + 
                   parseFloat(m.sectionTitle.marginTop);
  console.log(`\nTotal gap = ${totalGap}px (Δ${totalGap % 4}px) ${totalGap % 4 === 0 ? '✓' : '✗'}`);
  
  await browser.close();
})();
