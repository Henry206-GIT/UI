/**
 * Statistics Module
 *
 * Handles the display and animation of statistics including:
 * - Updating stat values with smooth animations
 * - Animating number transitions
 * - Managing auto-paused campaign icon pulsing
 */

import { prefersReducedMotion } from './state.js';

// Statistiken aktualisieren mit Animation
export function updateStats(stats) {
    animateValue('totalCampaigns', stats.total_campaigns);
    animateValue('activeCampaigns', stats.active);
    animateValue('manualPausedCampaigns', stats.manual_paused || 0);
    animateValue('autoPausedCampaigns', stats.auto_paused || 0);
    animateValue('totalSent', stats.total_sent, true);
    animateValue('totalRemaining', stats.total_remaining, true);

    // Pulsier-Animation für Auto-Pausiert Icon
    const autoPausedIcon = document.getElementById('autoPausedIcon');
    if (autoPausedIcon) {
        if (stats.auto_paused > 0) {
            autoPausedIcon.classList.add('stat-icon-pulse');
        } else {
            autoPausedIcon.classList.remove('stat-icon-pulse');
        }
    }
}

// Wert mit Animation aktualisieren
export function animateValue(elementId, newValue, useLocale = false) {
    const element = document.getElementById(elementId);
    if (!element) return;

    const currentValue = parseFloat(element.textContent.replace(/\./g, '')) || 0;

    // Skip animation if reduced motion is preferred
    if (prefersReducedMotion || currentValue === newValue) {
        element.textContent = useLocale ? newValue.toLocaleString('de-DE') : newValue;
        return;
    }

    const duration = 500;
    const startTime = performance.now();
    const difference = newValue - currentValue;

    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeProgress = easeOutCubic(progress);
        const value = Math.round(currentValue + (difference * easeProgress));

        element.textContent = useLocale ? value.toLocaleString('de-DE') : value;

        if (progress < 1) {
            requestAnimationFrame(update);
        }
    }

    requestAnimationFrame(update);
}

// Easing function
export function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
}
