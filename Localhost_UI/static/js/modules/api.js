/**
 * API Module
 *
 * Handles all API communication with the backend including:
 * - Loading campaign data from the server
 * - Managing scheduler status
 * - Updating timer values
 */

import { setSchedulerRunning, getSchedulerRunning, setNextJobSeconds, campaignTimers,
         freezeActiveTimers, clearFrozenTimers } from './state.js';
import { updateStats } from './stats.js';
import { updateCampaignsList } from './campaigns.js';
import { updateTimestamp, showError } from './ui.js';
import { checkSchedulerWarning } from './scheduler.js';
import { startTimerUpdates, stopTimerUpdates, updateCountdownTimers } from './timers.js';

// Daten laden
export async function loadCampaigns() {
    try {
        const response = await fetch('/api/campaigns');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();

        // Zustand VOR Update merken
        const wasRunning = getSchedulerRunning();

        // Speichere Scheduler-Status und Job-Zeit global
        setSchedulerRunning(data.scheduler_running || false);
        setNextJobSeconds(data.next_job_seconds || null);

        if (data.scheduler_running) {
            // Scheduler läuft: frische Backend-Werte nehmen, Frozen-Werte löschen
            clearFrozenTimers();
            data.campaigns.forEach(c => {
                campaignTimers.set(c.index, c.time_remaining_seconds ?? null);
            });
        } else {
            // Scheduler gestoppt: eingefrorene Werte aus localStorage nutzen
            const frozenStr = localStorage.getItem('scheduler-frozen-timers');
            const frozen = frozenStr ? JSON.parse(frozenStr) : null;

            if (frozen) {
                // Eingefrorene Werte vorhanden: aktive Kampagnen einfrieren,
                // pausierte/andere Kampagnen bekommen Backend-Werte (vom Backend korrekt eingefroren)
                data.campaigns.forEach(c => {
                    if (c.status === 'active' && frozen[c.index] !== undefined) {
                        campaignTimers.set(c.index, frozen[c.index]);
                    } else {
                        campaignTimers.set(c.index, c.time_remaining_seconds ?? null);
                    }
                });
            } else {
                // Keine eingefrorenen Werte (erster Load mit gestopptem Scheduler):
                // Backend-Werte einmalig laden und sofort einfrieren
                data.campaigns.forEach(c => {
                    campaignTimers.set(c.index, c.time_remaining_seconds ?? null);
                });
                freezeActiveTimers();
            }
        }

        updateStats(data.stats);
        updateCampaignsList(data.campaigns);
        updateTimestamp(data.timestamp);

        // Prüfe Scheduler-Status und aktualisiere Warnung
        await checkSchedulerWarning(data.stats);

        // Timer-Updates basierend auf Scheduler-Status
        if (data.scheduler_running) {
            startTimerUpdates();
        } else {
            stopTimerUpdates();
            // Einmaliges Update um eingefrorene Zeit anzuzeigen
            updateCountdownTimers();
        }
    } catch (error) {
        console.error('Fehler beim Laden der Daten:', error);
        showError();
    }
}
