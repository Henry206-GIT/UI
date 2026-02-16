#!/usr/bin/env node
// Measure specific spacing: stats-grid → "Kampagnen Übersicht"

const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    await page.goto('http://localhost:5001', {
      waitUntil: 'networkidle2',
      timeout: 10000
    });

    await page.waitForSelector('.header', { timeout: 5000 });

    const measurement = await page.evaluate(() => {
      const header = document.querySelector('.header');
      const statsGrid = document.querySelector('.stats-grid');
      const searchContainer = document.querySelector('.search-container');
      const campaignsList = document.querySelector('.campaigns-list');
      const firstSectionHeader = document.querySelector('.section-header');

      const headerRect = header.getBoundingClientRect();
      const statsGridRect = statsGrid.getBoundingClientRect();
      const searchRect = searchContainer.getBoundingClientRect();
      const campaignsListRect = campaignsList.getBoundingClientRect();
      const sectionHeaderRect = firstSectionHeader.getBoundingClientRect();

      // Calculate gaps
      const headerToStats = statsGridRect.top - (headerRect.top + headerRect.height);
      const statsToSearch = searchRect.top - (statsGridRect.top + statsGridRect.height);
      const searchToCampaignsList = campaignsListRect.top - (searchRect.top + searchRect.height);
      const campaignsListToSectionHeader = sectionHeaderRect.top - (campaignsListRect.top + campaignsListRect.height);

      return {
        header: { top: Math.round(headerRect.top), height: Math.round(headerRect.height) },
        statsGrid: { top: Math.round(statsGridRect.top), height: Math.round(statsGridRect.height) },
        searchContainer: { top: Math.round(searchRect.top), height: Math.round(searchRect.height) },
        campaignsList: { top: Math.round(campaignsListRect.top), height: Math.round(campaignsListRect.height) },
        sectionHeader: { top: Math.round(sectionHeaderRect.top), height: Math.round(sectionHeaderRect.height) },
        gaps: {
          headerToStats: Math.round(headerToStats),
          statsToSearch: Math.round(statsToSearch),
          searchToCampaignsList: Math.round(searchToCampaignsList),
          campaignsListToSectionHeader: Math.round(campaignsListToSectionHeader)
        }
      };
    });

    console.log('\n📐 DETAILED SPACING ANALYSIS\n');
    console.log('='.repeat(70));

    console.log('\n.header');
    console.log(`  Y: ${measurement.header.top}px`);
    console.log(`  Height: ${measurement.header.height}px`);
    console.log(`  Bottom: ${measurement.header.top + measurement.header.height}px`);

    console.log(`\n  ↓ GAP: ${measurement.gaps.headerToStats}px (Δ${measurement.gaps.headerToStats % 4}px) ${measurement.gaps.headerToStats % 4 === 0 ? '✓' : '✗'}`);

    console.log('\n.stats-grid (alle stat-cards zusammen)');
    console.log(`  Y: ${measurement.statsGrid.top}px`);
    console.log(`  Height: ${measurement.statsGrid.height}px`);
    console.log(`  Bottom: ${measurement.statsGrid.top + measurement.statsGrid.height}px`);

    console.log(`\n  ↓ GAP: ${measurement.gaps.statsToSearch}px (Δ${measurement.gaps.statsToSearch % 4}px) ${measurement.gaps.statsToSearch % 4 === 0 ? '✓' : '✗'}`);

    console.log('\n.search-container');
    console.log(`  Y: ${measurement.searchContainer.top}px`);
    console.log(`  Height: ${measurement.searchContainer.height}px`);
    console.log(`  Bottom: ${measurement.searchContainer.top + measurement.searchContainer.height}px`);

    console.log(`\n  ↓ GAP: ${measurement.gaps.searchToCampaignsList}px (Δ${measurement.gaps.searchToCampaignsList % 4}px) ${measurement.gaps.searchToCampaignsList % 4 === 0 ? '✓' : '✗'}`);

    console.log('\n.campaigns-list');
    console.log(`  Y: ${measurement.campaignsList.top}px`);
    console.log(`  Height: ${measurement.campaignsList.height}px`);

    console.log(`\n  ↓ GAP: ${measurement.gaps.campaignsListToSectionHeader}px (Δ${measurement.gaps.campaignsListToSectionHeader % 4}px) ${measurement.gaps.campaignsListToSectionHeader % 4 === 0 ? '✓' : '✗'}`);

    console.log('\n.section-header ("Kampagnen Übersicht")');
    console.log(`  Y: ${measurement.sectionHeader.top}px`);
    console.log(`  Height: ${measurement.sectionHeader.height}px`);

    console.log('\n' + '='.repeat(70));

    console.log('\n📊 Zusammenfassung:');
    console.log(`   Stats-Grid → "Kampagnen Übersicht": ${measurement.gaps.statsToSearch + measurement.gaps.searchToCampaignsList + measurement.searchContainer.height + measurement.gaps.campaignsListToSectionHeader}px gesamt`);
    console.log(`   Davon Search-Container: ${measurement.searchContainer.height}px`);
    console.log(`   Reine Abstände: ${measurement.gaps.statsToSearch + measurement.gaps.searchToCampaignsList + measurement.gaps.campaignsListToSectionHeader}px`);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await browser.close();
  }
})();
