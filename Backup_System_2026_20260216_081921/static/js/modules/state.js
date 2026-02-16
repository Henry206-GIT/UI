/**
 * Global State Module
 *
 * Manages all global state variables for the application including:
 * - Update intervals and focus states
 * - Campaign data and search state
 * - Scheduler status and timers
 * - User preferences
 */

export let updateInterval;
export let isInputFocused = false;
export let currentCampaigns = [];
export let searchTerm = '';
export let searchActive = false;
export let expandedCampaigns = new Set(); // Track which campaigns are expanded
let _schedulerRunning = false; // Track scheduler status (private)
export let nextJobSeconds = null; // Sekunden bis zum nächsten Scheduler-Job
export let campaignTimers = new Map(); // campaign_index -> Sekunden (vom Backend)

// Check for reduced motion preference
export const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Getter für schedulerRunning - damit alle Module immer den aktuellen Wert sehen
export function getSchedulerRunning() {
    return _schedulerRunning;
}

// Legacy export für Rückwärtskompatibilität - wird aber nicht mehr verwendet
export let schedulerRunning = _schedulerRunning;

// Setter functions to allow mutation from other modules
export function setUpdateInterval(value) {
    updateInterval = value;
}

export function setIsInputFocused(value) {
    isInputFocused = value;
}

export function setCurrentCampaigns(value) {
    currentCampaigns = value;
}

export function setSearchTerm(value) {
    searchTerm = value;
}

export function setSearchActive(value) {
    searchActive = value;
}

export function setSchedulerRunning(value) {
    _schedulerRunning = value;
    schedulerRunning = value; // Legacy
}

export function setNextJobSeconds(value) {
    nextJobSeconds = value;
}

// Speichert aktuelle Timer-Werte aller Kampagnen in localStorage (beim Scheduler-Stop)
export function freezeActiveTimers() {
    const frozen = {};
    campaignTimers.forEach((val, key) => {
        if (val !== null && val !== undefined) {
            frozen[key] = val;
        }
    });
    localStorage.setItem('scheduler-frozen-timers', JSON.stringify(frozen));
}

// Löscht eingefrorene Timer-Werte (beim Scheduler-Start)
export function clearFrozenTimers() {
    localStorage.removeItem('scheduler-frozen-timers');
}
