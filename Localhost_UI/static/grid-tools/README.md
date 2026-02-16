# Grid Debug Tools Archive

These files were development/debugging tools used during the 8pt grid system implementation.

**Status:** Archived (not used in production)

**Production file:** `auto_grid_snap.js` (parent directory)

## File Inventory

**Measurement Tools (7 files):**
- measure_grid.js - Measures element heights against grid
- measure_card.js - Campaign card measurements
- measure_card_inner.js - Inner card component measurements
- measure_spacing.js - Spacing analysis
- measure_specific.js - Targeted element measurements
- measure_stat_cards.js - Statistics card measurements
- measure_title.js - Title alignment checks

**Alignment Checkers (4 files):**
- check_4px_alignment.js - 4px sub-grid verification
- check_campaign_margins.js - Campaign card margin analysis
- check_margins.js - General margin checks
- check_parents.js - Parent element analysis
- check_structure.js - DOM structure validation

**Test & Debug Tools (3 files):**
- debug_timer.js - Puppeteer-based timer debugging
- analyze_layout.js - Layout analysis
- full_layout.js - Complete layout inspection
- grid_test.js - Grid system testing
- test_4px_grid.js - 4px grid testing

**Archived on:** 2026-02-12

---

## Why Archived?

These tools were invaluable during development but are not needed in production:
- Grid system is now stable and complete
- All measurements have been validated
- Alignment issues have been resolved
- Production uses `auto_grid_snap.js` for real-time grid alignment

## If You Need Them Again

All files are preserved here for reference or future grid system modifications.
