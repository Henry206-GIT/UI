/**
 * Scheduler Module
 *
 * Manages scheduler-related functionality including:
 * - Checking scheduler warnings
 * - Starting scheduler from warning banner
 */

import { getSchedulerRunning } from './state.js';
import { loadCampaigns } from './api.js';

// ===== SCHEDULER WARNUNG =====
export async function checkSchedulerWarning(stats) {
    const warning = document.getElementById('schedulerWarning');
    if (!warning) return;

    // Zeige Warnung wenn: Scheduler gestoppt UND aktive Kampagnen > 0
    if (!getSchedulerRunning() && stats.active > 0) {
        warning.classList.remove('hidden');
    } else {
        warning.classList.add('hidden');
    }
}

export async function startSchedulerFromWarning() {
    try {
        const response = await fetch('/api/scheduler/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        if (!response.ok) {
            throw new Error('Scheduler konnte nicht gestartet werden');
        }

        const data = await response.json();

        if (data.success) {
            // Verstecke Warnung sofort
            const warning = document.getElementById('schedulerWarning');
            if (warning) warning.classList.add('hidden');

            // Lade Daten neu
            await loadCampaigns();

            console.log('✅ Scheduler gestartet');
        } else {
            alert('Fehler: ' + data.message);
        }
    } catch (error) {
        console.error('Fehler beim Starten des Schedulers:', error);
        alert('Scheduler konnte nicht gestartet werden');
    }
}
