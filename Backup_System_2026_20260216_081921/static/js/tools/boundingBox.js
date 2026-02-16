/**
 * Bounding Box Snap Module
 *
 * After each accordion open/close animation (280ms), measures
 * the wrapper's actual pixel height and adds a padding-bottom
 * correction so the total height is a strict multiple of 8px.
 * This keeps the vertical rhythm (baseline grid) intact for all
 * content that follows the expanded card.
 */

/**
 * Snap an expanded campaign card's wrapper height to the
 * nearest 8pt (8px) boundary by adding a padding-bottom
 * correction of 0–7 px.
 * @param {string|number} campaignId
 */
export function snapCardToBoundingBox(campaignId) {
    const UNIT = 8; // px – must match --baseline CSS variable
    const card = document.getElementById(`campaign-card-${campaignId}`);
    if (!card) return;

    const wrapper = card.querySelector('.campaign-details-wrapper');
    if (!wrapper) return;

    // Remove any previous correction first so we measure true height
    wrapper.style.paddingBottom = '';

    if (!card.classList.contains('is-open')) {
        // Closing: no correction needed
        return;
    }

    // Measure after layout settles
    requestAnimationFrame(() => {
        const wrapperH = wrapper.getBoundingClientRect().height;
        if (wrapperH === 0) return;

        // Snap UP to next 8px boundary
        const snapped    = Math.ceil(wrapperH / UNIT) * UNIT;
        const correction = snapped - wrapperH;

        // Only apply if correction is a real sub-unit gap (0 < Δ < 8px)
        // Avoid adding 8px when height is already perfectly on-grid.
        if (correction > 0.5 && correction < UNIT) {
            wrapper.style.paddingBottom = `${Math.round(correction)}px`;
        }

        // Refresh column overlay if debug is active
        if (typeof window.updateGridColumnOverlay === 'function') {
            window.updateGridColumnOverlay();
        }
    });
}

/**
 * Patch the toggleCampaignCard function to trigger bounding-box snap
 * after the 280ms CSS animation completes.
 *
 * This function should be called after toggleCampaignCard is available.
 * @param {Function} originalToggle - The original toggleCampaignCard function
 * @returns {Function} - The patched function
 */
export function patchToggleCampaignCard(originalToggle) {
    return function(campaignId) {
        originalToggle(campaignId);
        // Wait for CSS transition to finish (280ms) + small buffer
        setTimeout(() => snapCardToBoundingBox(campaignId), 300);
    };
}
