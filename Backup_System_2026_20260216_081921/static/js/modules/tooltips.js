/**
 * Tooltips Module
 *
 * Standalone tooltip system with:
 * - Delayed tooltip display (3 seconds)
 * - Smart positioning with viewport bounds checking
 * - Pause auto-refresh while tooltip is visible
 * - Automatic initialization for dynamically added elements
 */

import { pauseAutoRefresh, resumeAutoRefresh } from './ui.js';

// ===== EIGENSTÄNDIGES TOOLTIP SYSTEM =====
const tooltipTimers = new Map(); // Speichert Timer pro Element
let tooltipElement = null; // Das zentrale Tooltip-DOM-Element
let currentTooltipTarget = null; // Aktuelles Element mit Tooltip

// Erstelle das zentrale Tooltip-Element
export function createTooltipElement() {
    if (tooltipElement) return;

    tooltipElement = document.createElement('div');
    tooltipElement.className = 'custom-tooltip';
    tooltipElement.style.cssText = `
        position: fixed;
        background: var(--text-primary);
        color: var(--bg-card);
        padding: 12px 16px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        line-height: 1.5;
        text-align: center;
        white-space: normal;
        word-wrap: break-word;
        max-width: 320px;
        min-width: 200px;
        box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.95);
        z-index: 99999;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.2s ease;
    `;
    document.body.appendChild(tooltipElement);
}

export function positionTooltip(element, text) {
    if (!tooltipElement) return;

    // Setze Text
    tooltipElement.textContent = text;
    tooltipElement.style.opacity = '0';
    tooltipElement.style.display = 'block';

    // Warte kurz damit Browser das Layout berechnen kann
    requestAnimationFrame(() => {
        const elementRect = element.getBoundingClientRect();
        const tooltipRect = tooltipElement.getBoundingClientRect();

        // Berechne Position (zentriert über dem Element)
        let left = elementRect.left + (elementRect.width / 2) - (tooltipRect.width / 2);
        let top = elementRect.top - tooltipRect.height - 12; // 12px Abstand

        // Viewport-Grenzen prüfen und anpassen
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const padding = 10;

        // Horizontale Anpassung
        if (left < padding) {
            left = padding;
        } else if (left + tooltipRect.width > viewportWidth - padding) {
            left = viewportWidth - tooltipRect.width - padding;
        }

        // Vertikale Anpassung (wenn nicht genug Platz oben, zeige unten)
        if (top < padding) {
            top = elementRect.bottom + 12;
        }

        // Setze finale Position
        tooltipElement.style.left = `${left}px`;
        tooltipElement.style.top = `${top}px`;
        tooltipElement.style.opacity = '1';
    });
}

export function showTooltip(element) {
    const tooltipText = element.getAttribute('data-tooltip');
    if (!tooltipText) return;

    currentTooltipTarget = element;
    positionTooltip(element, tooltipText);

    // Pausiere Auto-Refresh während Tooltip sichtbar ist
    pauseAutoRefresh();
}

export function hideTooltip(element) {
    if (tooltipElement) {
        tooltipElement.style.opacity = '0';
        setTimeout(() => {
            if (tooltipElement) {
                tooltipElement.style.display = 'none';
            }
        }, 200);
    }

    currentTooltipTarget = null;

    // Reaktiviere Auto-Refresh wenn Tooltip versteckt wird
    resumeAutoRefresh();
}

export function initTooltips() {
    // Alle Elemente mit data-tooltip Attribut die noch nicht initialisiert sind
    const tooltipElements = document.querySelectorAll('[data-tooltip]:not([data-tooltip-init])');

    if (tooltipElements.length > 0) {
        console.log(`[Tooltip] Initialisiere ${tooltipElements.length} neue Tooltip-Elemente`);
    }

    tooltipElements.forEach(element => {
        // Markiere als initialisiert um Duplikate zu vermeiden
        element.setAttribute('data-tooltip-init', 'true');

        element.addEventListener('mouseenter', (e) => {
            // Stoppe alle anderen Tooltips
            tooltipTimers.forEach((timer, el) => {
                clearTimeout(timer);
                hideTooltip(el);
            });
            tooltipTimers.clear();

            // Starte 3-Sekunden Timer für dieses Element (kürzer als Auto-Refresh)
            const timer = setTimeout(() => {
                showTooltip(element);
                tooltipTimers.delete(element);
            }, 3000);

            tooltipTimers.set(element, timer);
        });

        element.addEventListener('mouseleave', (e) => {
            // Prüfe ob die Maus wirklich das Element verlassen hat (nicht nur zu einem Kind-Element)
            if (e.relatedTarget && element.contains(e.relatedTarget)) {
                return;
            }

            // Stoppe Timer und verstecke Tooltip für dieses Element
            const timer = tooltipTimers.get(element);
            if (timer) {
                clearTimeout(timer);
                tooltipTimers.delete(element);
            }
            hideTooltip(element);
        });

        // Verstecke Tooltip bei Klick
        element.addEventListener('click', (e) => {
            const timer = tooltipTimers.get(element);
            if (timer) {
                clearTimeout(timer);
                tooltipTimers.delete(element);
            }
            hideTooltip(element);
        });
    });
}

// Aktualisiere Tooltip-Position bei Scroll oder Resize
export function setupTooltipEventHandlers() {
    window.addEventListener('scroll', () => {
        if (currentTooltipTarget && tooltipElement && tooltipElement.style.opacity === '1') {
            const tooltipText = currentTooltipTarget.getAttribute('data-tooltip');
            positionTooltip(currentTooltipTarget, tooltipText);
        }
    }, { passive: true });

    window.addEventListener('resize', () => {
        if (currentTooltipTarget && tooltipElement && tooltipElement.style.opacity === '1') {
            const tooltipText = currentTooltipTarget.getAttribute('data-tooltip');
            positionTooltip(currentTooltipTarget, tooltipText);
        }
    });
}

// Observer für dynamisch hinzugefügte Elemente
export function setupTooltipObserver() {
    const tooltipObserver = new MutationObserver((mutations) => {
        // Prüfe ob neue Elemente mit data-tooltip hinzugefügt wurden
        let hasNewTooltips = false;
        mutations.forEach(mutation => {
            if (mutation.addedNodes.length > 0) {
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType === 1) {
                        // Prüfe ob das Element selbst oder Kindelemente data-tooltip haben
                        if (node.hasAttribute && node.hasAttribute('data-tooltip') && !node.hasAttribute('data-tooltip-init')) {
                            hasNewTooltips = true;
                        } else if (node.querySelector) {
                            const newTooltips = node.querySelectorAll('[data-tooltip]:not([data-tooltip-init])');
                            if (newTooltips.length > 0) {
                                hasNewTooltips = true;
                            }
                        }
                    }
                });
            }
        });

        // Nur initialisieren wenn wirklich neue Tooltips gefunden wurden
        if (hasNewTooltips) {
            initTooltips();
        }
    });

    // Beobachte Änderungen im campaignsList Container
    const campaignsList = document.getElementById('campaignsList');
    if (campaignsList) {
        tooltipObserver.observe(campaignsList, {
            childList: true,
            subtree: true
        });
    }
}
