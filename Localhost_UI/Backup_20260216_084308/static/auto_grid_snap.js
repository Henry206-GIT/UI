// ============================================================
// AUTOMATIC GRID SNAP SYSTEM
// Forces ALL elements to align to 4px grid automatically
// ============================================================

(function AutoGridSnap() {
    const GRID_UNIT = 4; // Base grid unit in pixels
    const GRID_ORIGIN_Y = 24; // Y-origin (header top)

    // Elements to auto-snap
    const SNAP_SELECTORS = [
        '.stat-card',
        '.campaign-card',
        '.header',
        '.section-title',
        '.search-container',
        '.detail-item',
        '.control-button',
        '.countdown-timer',
        '.section-header',
        '.progress-bar'
    ];

    /**
     * Snap an element's height to nearest grid multiple
     */
    function snapElementHeight(el) {
        const rect = el.getBoundingClientRect();
        const currentHeight = rect.height;
        const targetHeight = Math.ceil(currentHeight / GRID_UNIT) * GRID_UNIT;

        if (currentHeight !== targetHeight) {
            const cs = window.getComputedStyle(el);
            const paddingTop = parseFloat(cs.paddingTop) || 0;
            const paddingBottom = parseFloat(cs.paddingBottom) || 0;
            const borderTop = parseFloat(cs.borderTopWidth) || 0;
            const borderBottom = parseFloat(cs.borderBottomWidth) || 0;

            // Calculate correction needed
            const correction = targetHeight - currentHeight;

            // Apply correction via padding-bottom
            if (correction > 0 && correction < GRID_UNIT) {
                const newPaddingBottom = paddingBottom + correction;
                el.style.paddingBottom = `${newPaddingBottom}px`;
                return true;
            }
        }
        return false;
    }

    /**
     * Snap an element's top position to grid
     */
    function snapElementPosition(el) {
        const rect = el.getBoundingClientRect();
        const absTop = rect.top + window.scrollY;
        const relTop = absTop - GRID_ORIGIN_Y;
        const delta = relTop % GRID_UNIT;

        if (delta !== 0 && delta < GRID_UNIT / 2) {
            const cs = window.getComputedStyle(el);
            const currentMarginTop = parseFloat(cs.marginTop) || 0;
            const correction = GRID_UNIT - delta;

            // Apply correction via margin-top
            if (correction > 0 && correction < GRID_UNIT) {
                el.style.marginTop = `${currentMarginTop + correction}px`;
                return true;
            }
        }
        return false;
    }

    /**
     * Run auto-snap on all elements
     */
    function runAutoSnap() {
        let snapped = 0;

        SNAP_SELECTORS.forEach(selector => {
            const elements = document.querySelectorAll(selector);
            elements.forEach(el => {
                // Skip if already marked as snapped
                if (el.dataset.gridSnapped === 'true') return;

                // Try to snap height
                if (snapElementHeight(el)) {
                    snapped++;
                    el.dataset.gridSnapped = 'true';
                }

                // Try to snap position
                if (snapElementPosition(el)) {
                    snapped++;
                }
            });
        });

        if (snapped > 0) {
            console.log(`⚡ Auto-Grid-Snap: corrected ${snapped} elements`);
        }
    }

    /**
     * Enable/disable auto-snap
     */
    let autoSnapEnabled = false;
    let observer = null;

    window.enableAutoGridSnap = function() {
        if (autoSnapEnabled) return;
        autoSnapEnabled = true;

        console.log('✓ Auto-Grid-Snap ENABLED');

        // Run initial snap
        runAutoSnap();

        // Watch for DOM changes
        observer = new MutationObserver(() => {
            requestAnimationFrame(runAutoSnap);
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: false
        });

        // Re-run on window resize
        window.addEventListener('resize', runAutoSnap);
    };

    window.disableAutoGridSnap = function() {
        if (!autoSnapEnabled) return;
        autoSnapEnabled = false;

        console.log('✗ Auto-Grid-Snap DISABLED');

        if (observer) {
            observer.disconnect();
            observer = null;
        }

        // Remove all corrections
        SNAP_SELECTORS.forEach(selector => {
            document.querySelectorAll(selector).forEach(el => {
                el.style.paddingBottom = '';
                el.style.marginTop = '';
                delete el.dataset.gridSnapped;
            });
        });
    };

    // Expose manual snap function
    window.runAutoGridSnap = runAutoSnap;

    // Auto-enable if URL param present
    if (window.location.search.includes('autosnap=1')) {
        setTimeout(() => window.enableAutoGridSnap(), 1000);
    }

})();
