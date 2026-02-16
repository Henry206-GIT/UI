/**
 * Grid Debug Visualizer v2
 *
 * Development tool for visualizing baseline grid and checking alignment.
 *
 * Features:
 *  • 5 grid modes: 4 | 8 | 16 | 24 | 32 px
 *    each with its own colour (purple/red/blue/green/amber)
 *    and dual-layer gradient (sub-unit + major unit)
 *  • SCROLL-ANCHORED rows: background-position-y is
 *    recomputed on every scroll event so grid lines stay
 *    locked to the document origin (the header top edge),
 *    not the viewport – they "travel with" the content.
 *  • Columns: 12-col layout grid, recomputed from
 *    container.getBoundingClientRect() on resize/scroll.
 *  • Snap-Check: scans key elements in the live DOM,
 *    measures top + height % gridSize, adds CSS outline:
 *      .grid-snap-ok   → delta 0 px   (green)
 *      .grid-snap-warn → delta 1-3 px (orange)
 *      .grid-snap-err  → delta 4+ px  (red)
 *    Outlines use CSS `outline` (not border) so they have
 *    ZERO layout impact. Stats bar shows ok/warn/err count.
 */

(function GridVisualizer() {
    // ── Constants ──────────────────────────────────────────
    const COLS    = 12;
    const GUTTER  = 24; // px, matches --grid-gutter

    // Row colours [minor, major] per grid size
    // Minor = the dense lines; major = every Nth line (4× grid)
    const MODE_CFG = {
        4:  { minor: 'rgba(168,85,247,0.20)', major: 'rgba(168,85,247,0.40)', majorMult: 4  },
        8:  { minor: 'rgba(220,38,38, 0.20)', major: 'rgba(220,38,38, 0.40)', majorMult: 4  },
        16: { minor: 'rgba(37,99,235, 0.18)', major: 'rgba(37,99,235, 0.38)', majorMult: 4  },
        24: { minor: 'rgba(5,150,105, 0.18)', major: 'rgba(5,150,105, 0.38)', majorMult: 3  },
        32: { minor: 'rgba(217,119,6, 0.22)', major: 'rgba(217,119,6, 0.45)', majorMult: 2  },
    };

    // Snap-check: which element types to audit
    const SNAP_TARGETS = [
        // Dashboard elements
        '.campaign-card', '.stat-card', '.header',
        '.control-button', '.countdown-timer',
        '.section-header', '.detail-item',
        '.progress-bar', '.search-input', '.search-container',

        // Modal structure
        '.modal-content', '.modal-header', '.modal-body',
        '.settings-section',

        // Modal UI elements
        '.status-display', '.button-group',
        '.btn-primary', '.btn-secondary', '.btn-action',
        '.form-group', '.jobs-info',

        // Modal inputs
        '.wait-time-inputs', '.wait-time-field',
        'input[type="text"]', 'input[type="number"]',

        // Theme & Glow Modal elements
        '.theme-mode-toggle', '.mode-btn',
        '.theme-presets-grid', '.preset-card',
        '.color-pickers-grid', '.color-picker-group',
        '.glow-status-block', '.glow-controls-grid', '.glow-row',

        // Campaign Detail Page elements
        '.detail-page', '.detail-back-btn', '.detail-page-header',
        '.detail-section', '.detail-section-title',
        '.detail-status-grid', '.detail-stat',
        '.detail-scheduler-warning', '.detail-pause-info',
        '.detail-progress-bar-track', '.detail-progress-bar-fill',
        '.email-table', '.email-table th', '.email-table td',
        '.table-controls', '.table-filter-btn',
        '.detail-actions', '.status-badge',

        // Kompakte Campaign Card Elemente
        '.campaign-compact-info', '.campaign-compact-stat', '.countdown-timer-compact',
        '.status-timer-container', '.status-badge-row',
    ];

    // ── State ──────────────────────────────────────────────
    let isActive       = false;
    let currentMode    = 8;    // px
    let snapActive     = false;
    let snapTimer      = null;
    let gridOriginY    = 0;    // document-space Y of first grid anchor
    let gridOriginX    = 0;    // document-space X of first grid anchor (container left)

    // ── Row layer helpers ──────────────────────────────────

    /** Build the CSS repeating-gradient string for the row layer */
    function buildRowGradient(size) {
        const cfg       = MODE_CFG[size] || MODE_CFG[8];
        const majorSize = size * cfg.majorMult;
        // Minor lines (every `size` px)
        const minorGrad = [
            `repeating-linear-gradient(to bottom,`,
            `  transparent 0px, transparent ${size - 1}px,`,
            `  ${cfg.minor} ${size - 1}px, ${cfg.minor} ${size}px`,
            `)`
        ].join('\n');
        // Major lines (every majorSize px) – slightly thicker/darker
        const majorGrad = [
            `repeating-linear-gradient(to bottom,`,
            `  transparent 0px, transparent ${majorSize - 1}px,`,
            `  ${cfg.major} ${majorSize - 1}px, ${cfg.major} ${majorSize}px`,
            `)`
        ].join('\n');
        return { image: `${majorGrad}, ${minorGrad}`, size: `100% ${majorSize}px, 100% ${size}px` };
    }

    /** Apply gradient to row layer */
    function applyRowLayer() {
        const rowsEl = document.getElementById('gridDebugRows');
        if (!rowsEl) return;
        const g = buildRowGradient(currentMode);
        rowsEl.style.backgroundImage = g.image;
        rowsEl.style.backgroundSize  = g.size;
        updateRowScroll(); // position anchor
    }

    /** Build the CSS repeating-gradient string for the VERTICAL layer */
    function buildVertGradient(size) {
        const cfg       = MODE_CFG[size] || MODE_CFG[8];
        const majorSize = size * cfg.majorMult;
        // Minor lines (every `size` px horizontally)
        const minorGrad = [
            `repeating-linear-gradient(to right,`,
            `  transparent 0px, transparent ${size - 1}px,`,
            `  ${cfg.minor} ${size - 1}px, ${cfg.minor} ${size}px`,
            `)`
        ].join('\n');
        // Major lines (every majorSize px)
        const majorGrad = [
            `repeating-linear-gradient(to right,`,
            `  transparent 0px, transparent ${majorSize - 1}px,`,
            `  ${cfg.major} ${majorSize - 1}px, ${cfg.major} ${majorSize}px`,
            `)`
        ].join('\n');
        return { image: `${majorGrad}, ${minorGrad}`, size: `${majorSize}px 100%, ${size}px 100%` };
    }

    /** Apply gradient to vertical layer */
    function applyVertLayer() {
        const vertsEl = document.getElementById('gridDebugVerts');
        if (!vertsEl) return;
        const g = buildVertGradient(currentMode);
        vertsEl.style.backgroundImage = g.image;
        vertsEl.style.backgroundSize  = g.size;
        updateVertScroll(); // position anchor
    }

    /**
     * Shift background-position-y so grid lines stay anchored
     * to the document (gridOriginY) regardless of scroll offset.
     *
     * Formula:
     *   offset = ((gridOriginY - scrollY) mod gridSize + gridSize) mod gridSize
     *
     * At scrollY=0:   lines appear at gridOriginY, gridOriginY+N*size, …
     * At scrollY=Δ:   same document positions, new viewport positions.
     */
    function updateRowScroll() {
        const rowsEl = document.getElementById('gridDebugRows');
        if (!rowsEl || !isActive) return;

        const size   = currentMode;
        const scroll = window.scrollY;

        // Anchor: offset from viewport top that places first line at gridOriginY
        const rawOffset = (gridOriginY - scroll) % size;
        // JS modulo can be negative – force positive
        const offset    = ((rawOffset % size) + size) % size;

        // Apply to both gradient layers simultaneously
        rowsEl.style.backgroundPositionY = `${offset}px, ${offset}px`;
    }

    /**
     * Shift background-position-x so VERTICAL grid lines stay anchored
     * to the document (gridOriginX) regardless of horizontal scroll.
     *
     * Same formula as updateRowScroll but for X axis.
     */
    function updateVertScroll() {
        const vertsEl = document.getElementById('gridDebugVerts');
        if (!vertsEl || !isActive) return;

        const size   = currentMode;
        const scroll = window.scrollX;

        // Anchor: offset from viewport left that places first line at gridOriginX
        const rawOffset = (gridOriginX - scroll) % size;
        // JS modulo can be negative – force positive
        const offset    = ((rawOffset % size) + size) % size;

        // Apply to both gradient layers simultaneously
        vertsEl.style.backgroundPositionX = `${offset}px, ${offset}px`;
    }

    // ── Column layer helper ────────────────────────────────

    /** Compute container position and paint 12-column gradient */
    function updateColumnOverlay() {
        const colsEl    = document.getElementById('gridDebugCols');
        const container = document.querySelector('.container');
        if (!colsEl || !container || !isActive) return;

        const rect = container.getBoundingClientRect();
        const colW = (rect.width - (COLS - 1) * GUTTER) / COLS;
        if (colW <= 0) return;

        const COL_COLOR = 'rgba(37,99,235,0.07)';
        const stops = [`transparent 0px`];
        if (rect.left > 0) stops.push(`transparent ${rect.left}px`);

        let x = rect.left;
        for (let i = 0; i < COLS; i++) {
            const s = x, e = x + colW;
            stops.push(`${COL_COLOR} ${s}px`, `${COL_COLOR} ${e}px`);
            x = e + GUTTER;
            stops.push(
                `transparent ${e}px`,
                `transparent ${i < COLS - 1 ? x : 9999}px`
            );
        }
        colsEl.style.backgroundImage = `linear-gradient(to right, ${stops.join(',')})`;
    }

    // ── Snap-check ─────────────────────────────────────────

    function clearSnap() {
        document.querySelectorAll('.grid-snap-ok,.grid-snap-warn,.grid-snap-err')
            .forEach(el => {
                el.classList.remove('grid-snap-ok', 'grid-snap-warn', 'grid-snap-err');
            });
        // Remove margin-box overlays
        document.querySelectorAll('.margin-box-overlay').forEach(el => el.remove());
        const stats = document.getElementById('gridSnapStats');
        if (stats) stats.textContent = '';
    }

    function runSnap() {
        if (!snapActive || !isActive) return;
        clearSnap();

        const size  = currentMode;
        let ok = 0, warn = 0, err = 0;

        console.group(`🔍 Grid Snap Check (${size}px mode) — with MARGINS`);
        console.log(`Grid Origin: Y=${gridOriginY}px, X=${gridOriginX}px`);
        console.log(`Strategy: "Internal ≤ External" — measuring occupied space (margin + element + margin)`);

        SNAP_TARGETS.forEach(sel => {
            const elements = document.querySelectorAll(sel);
            if (elements.length === 0) return;

            console.groupCollapsed(`${sel} (${elements.length} elements)`);

            elements.forEach((el, idx) => {
                const r = el.getBoundingClientRect();
                if (r.height < 1) return; // invisible, skip

                // Get computed margins
                const computed = window.getComputedStyle(el);
                const marginTop = parseFloat(computed.marginTop) || 0;
                const marginBottom = parseFloat(computed.marginBottom) || 0;

                // Absolute Y in document space
                const absTop = r.top + window.scrollY;
                // Absolute Y of margin-box top edge
                const absMarginTop = absTop - marginTop;
                // Relative to our grid origin
                const relTop = absTop - gridOriginY;
                const relMarginTop = absMarginTop - gridOriginY;

                // Delta for element top edge
                const topDelta = Math.round(relTop % size);
                const snapTop  = Math.min(topDelta, size - topDelta);

                // Delta for margin-box top edge
                const marginTopDelta = Math.round(relMarginTop % size);
                const snapMarginTop = Math.min(marginTopDelta, size - marginTopDelta);

                // Delta for element height
                const hDelta   = Math.round(r.height % size);
                const snapH    = Math.min(hDelta, size - hDelta);

                // Total occupied space (margin-top + element + margin-bottom)
                const occupiedSpace = marginTop + r.height + marginBottom;
                const occupiedDelta = Math.round(occupiedSpace % size);
                const snapOccupied = Math.min(occupiedDelta, size - occupiedDelta);

                // Worst case: check margin-box alignment AND occupied space
                const worst = Math.max(snapMarginTop, snapOccupied);

                let status, cssClass;
                if (worst === 0)      { status = '✓ ON-GRID'; cssClass = 'grid-snap-ok';   ok++;   }
                else if (worst <= 3)  { status = '~ WARN';    cssClass = 'grid-snap-warn'; warn++; }
                else                  { status = '✗ ERROR';   cssClass = 'grid-snap-err';  err++;  }

                el.classList.add(cssClass);

                // Create visual margin-box overlay
                if (marginTop > 0 || marginBottom > 0) {
                    const overlay = document.createElement('div');
                    overlay.className = 'margin-box-overlay';
                    overlay.style.cssText = `
                        position: absolute;
                        left: ${r.left + window.scrollX}px;
                        top: ${absMarginTop}px;
                        width: ${r.width}px;
                        height: ${occupiedSpace}px;
                        border: 1px dashed rgba(147, 51, 234, 0.5);
                        background: rgba(147, 51, 234, 0.05);
                        pointer-events: none;
                        z-index: 8998;
                        box-sizing: border-box;
                    `;
                    document.body.appendChild(overlay);
                }

                // Log detailed info for non-perfect elements
                if (worst > 0) {
                    console.log(
                        `[${idx}] ${status} | ` +
                        `margin-box-top: ${Math.round(relMarginTop)}px (Δ${snapMarginTop}px) | ` +
                        `element-top: ${Math.round(relTop)}px (Δ${snapTop}px) | ` +
                        `height: ${Math.round(r.height)}px (Δ${snapH}px) | ` +
                        `margins: ${Math.round(marginTop)}px / ${Math.round(marginBottom)}px | ` +
                        `occupied: ${Math.round(occupiedSpace)}px (Δ${snapOccupied}px) | ` +
                        `worst: ${worst}px`,
                        el
                    );
                }
            });

            console.groupEnd();
        });

        console.log(`Summary: ✓${ok} ~${warn} ✗${err}`);
        console.groupEnd();

        const stats = document.getElementById('gridSnapStats');
        if (stats) {
            stats.innerHTML =
                `<span style="color:#059669">✓${ok}</span> ` +
                `<span style="color:#d97706">~${warn}</span> ` +
                `<span style="color:#dc2626">✗${err}</span>`;
        }
    }

    function scheduleSnap() {
        if (!snapActive) return;
        clearTimeout(snapTimer);
        snapTimer = setTimeout(runSnap, 120);
    }

    // ── Panel positioning ──────────────────────────────────

    function positionPanel() {
        const panel = document.getElementById('gridDebugPanel');
        if (!panel) return;
        // Fixed position: always top-right corner of viewport
        panel.style.top   = '16px';   // 2u spacing from top
        panel.style.right = '16px';   // 2u spacing from right
    }

    // ── Mode label ─────────────────────────────────────────

    function updateModeLabel() {
        const lbl = document.getElementById('gridModeLabel');
        if (lbl) lbl.textContent = `${currentMode}px`;
    }

    // ── Public API (attached to window) ───────────────────

    window.toggleGridDebug = function() {
        isActive = !isActive;

        const overlay = document.getElementById('gridOverlay');
        const panel   = document.getElementById('gridDebugPanel');
        const btn     = document.getElementById('gridDebugBtn');
        if (!overlay || !btn) return;

        overlay.classList.toggle('is-visible', isActive);
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
        btn.querySelector('span').textContent = isActive ? 'Grid: ON' : 'Grid';

        if (panel) {
            panel.classList.toggle('is-visible', isActive);
            if (isActive) positionPanel();
        }

        if (isActive) {
            // Measure grid origin from the header top edge and container left edge
            const hdr = document.querySelector('.header');
            const container = document.querySelector('.container');
            gridOriginY = hdr
                ? Math.round(hdr.getBoundingClientRect().top + window.scrollY)
                : 0;
            gridOriginX = container
                ? Math.round(container.getBoundingClientRect().left + window.scrollX)
                : 0;

            applyRowLayer();
            applyVertLayer();
            updateColumnOverlay();
            if (snapActive) runSnap();
        } else {
            clearSnap();
            snapActive = false;
            const snapBtn = document.getElementById('snapCheckBtn');
            if (snapBtn) snapBtn.classList.remove('snap-active');
            const stats = document.getElementById('gridSnapStats');
            if (stats) stats.textContent = '';
        }
    };

    window.setGridMode = function(px) {
        currentMode = px;
        updateModeLabel();

        // Update button active state
        document.querySelectorAll('[data-grid-px]').forEach(b => {
            b.classList.toggle('is-active', parseInt(b.dataset.gridPx) === px);
        });

        if (isActive) {
            applyRowLayer();
            applyVertLayer();
            if (snapActive) runSnap();
        }
    };

    window.toggleSnapCheck = function() {
        snapActive = !snapActive;
        const btn = document.getElementById('snapCheckBtn');
        if (btn) btn.classList.toggle('snap-active', snapActive);

        if (snapActive && isActive) runSnap();
        else clearSnap();
    };

    // Expose for use by snapCardToBoundingBox
    window.updateGridColumnOverlay = updateColumnOverlay;

    // ── Event listeners ────────────────────────────────────

    window.addEventListener('scroll', () => {
        if (!isActive) return;
        updateRowScroll();
        updateVertScroll();
        updateColumnOverlay();
        scheduleSnap();
    }, { passive: true });

    window.addEventListener('resize', () => {
        if (!isActive) return;
        positionPanel();
        applyRowLayer();
        applyVertLayer();
        updateColumnOverlay();
        scheduleSnap();
    }, { passive: true });

})();
