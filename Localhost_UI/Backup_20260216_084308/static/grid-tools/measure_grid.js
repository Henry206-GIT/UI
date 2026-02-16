// ============================================================
// Grid Measurement Tool
// Kopiere dieses Script in die Browser Console (F12)
// und führe es aus um alle Element-Höhen zu messen
// ============================================================

(function() {
    const GRID = 4; // px
    const selectors = [
        '.stat-card',
        '.campaign-card',
        '.header',
        '.control-button',
        '.countdown-timer',
        '.detail-item',
        '.progress-bar',
        '.search-input',
        '.section-header',
        '.campaign-header-clickable'
    ];

    console.clear();
    console.log('%c🔍 GRID MEASUREMENT REPORT', 'font-size:16px; font-weight:bold; color:#2563eb');
    console.log(`Grid: ${GRID}px | Time: ${new Date().toLocaleTimeString()}\n`);

    let totalElements = 0;
    let totalAligned = 0;
    let totalMisaligned = 0;

    selectors.forEach(sel => {
        const elements = document.querySelectorAll(sel);
        if (elements.length === 0) return;

        console.group(`${sel} (${elements.length} elements)`);

        elements.forEach((el, idx) => {
            const rect = el.getBoundingClientRect();
            const computed = window.getComputedStyle(el);

            const height = Math.round(rect.height);
            const paddingTop = parseFloat(computed.paddingTop);
            const paddingBottom = parseFloat(computed.paddingBottom);
            const borderTop = parseFloat(computed.borderTopWidth);
            const borderBottom = parseFloat(computed.borderBottomWidth);

            const heightMod = height % GRID;
            const heightAligned = heightMod === 0;

            const emoji = heightAligned ? '✓' : '✗';
            const color = heightAligned ? '#059669' : '#dc2626';

            totalElements++;
            if (heightAligned) totalAligned++;
            else totalMisaligned++;

            if (!heightAligned) {
                console.log(
                    `%c[${idx}] ${emoji} ${height}px (Δ${heightMod}px)`,
                    `color:${color}; font-weight:bold`,
                    {
                        height: `${height}px`,
                        padding: `${paddingTop}px / ${paddingBottom}px`,
                        border: `${borderTop}px / ${borderBottom}px`,
                        element: el
                    }
                );
            }
        });

        console.groupEnd();
    });

    console.log('\n' + '='.repeat(60));
    console.log(
        `%cSUMMARY: ${totalAligned}/${totalElements} aligned (${totalMisaligned} misaligned)`,
        `font-weight:bold; color:${totalMisaligned === 0 ? '#059669' : '#dc2626'}`
    );
    console.log('='.repeat(60));
})();
