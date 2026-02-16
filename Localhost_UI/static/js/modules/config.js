/**
 * Config Module
 *
 * Manages settings modal and configuration including:
 * - Opening/closing settings modal
 * - Loading and saving configuration
 * - Scheduler control (start/stop)
 * - Manual actions (response check, email send)
 * - Campaign management (add campaign)
 */

import { pauseAutoRefresh, resumeAutoRefresh } from './ui.js';
import { loadCampaigns } from './api.js';
import { openFarbenModal, closeFarbenModal } from './theme.js';
import { setSchedulerRunning, freezeActiveTimers, clearFrozenTimers } from './state.js';
import { stopTimerUpdates, startTimerUpdates, updateCountdownTimers } from './timers.js';

// ===== SETTINGS MODAL =====

// Settings Modal öffnen/schließen
export function openSettings() {
    document.getElementById('settingsModal').style.display = 'flex';
    loadSchedulerStatus();
    loadConfig();
    pauseAutoRefresh();
}

export function closeSettings() {
    document.getElementById('settingsModal').style.display = 'none';
    resumeAutoRefresh();
}

// Scheduler-Steuerung
export async function startScheduler() {
    try {
        const response = await fetch('/api/scheduler/start', { method: 'POST' });
        const result = await response.json();
        if (result.success) {
            // SOFORT State aktualisieren damit Timer reagieren
            setSchedulerRunning(true);
            // Eingefrorene Werte löschen, frischer Start
            clearFrozenTimers();
            // Timer-Updates sofort starten
            startTimerUpdates();
            alert('✅ Scheduler gestartet');
            loadSchedulerStatus();
            // Kampagnen NICHT neu laden um Race Condition zu vermeiden
        } else {
            alert('⚠️ ' + result.message);
        }
    } catch (error) {
        alert('❌ Fehler: ' + error.message);
    }
}

export async function stopScheduler() {
    try {
        const response = await fetch('/api/scheduler/stop', { method: 'POST' });
        const result = await response.json();
        if (result.success) {
            // SOFORT State aktualisieren damit Timer einfrieren
            setSchedulerRunning(false);
            // Timer-Werte sofort in localStorage einfrieren
            freezeActiveTimers();
            // Timer-Updates sofort stoppen
            stopTimerUpdates();
            // Einmaliges Update um eingefrorene Zeit anzuzeigen
            updateCountdownTimers();
            alert('✅ Scheduler gestoppt');
            loadSchedulerStatus();
            // Kampagnen NICHT neu laden um Race Condition zu vermeiden
        } else {
            alert('⚠️ ' + result.message);
        }
    } catch (error) {
        alert('❌ Fehler: ' + error.message);
    }
}

export async function loadSchedulerStatus() {
    try {
        const response = await fetch('/api/scheduler/status');
        const data = await response.json();

        const statusText = document.getElementById('schedulerStatusText');
        if (statusText) {
            statusText.textContent = data.scheduler_running ? '🟢 Läuft' : '🔴 Gestoppt';
        }

        // Jobs anzeigen
        const jobsInfo = document.getElementById('jobsInfo');
        if (jobsInfo && data.jobs && data.jobs.length > 0) {
            const jobsHtml = data.jobs.map(job => {
                const nextRun = job.next_run_time ?
                    new Date(job.next_run_time).toLocaleString('de-DE') :
                    'Nicht geplant';
                return `<div><strong>${job.id}:</strong> Nächster Run: ${nextRun}</div>`;
            }).join('');
            jobsInfo.innerHTML = jobsHtml;
        } else if (jobsInfo) {
            jobsInfo.innerHTML = '<div>Keine aktiven Jobs</div>';
        }
    } catch (error) {
        console.error('Fehler beim Laden des Scheduler-Status:', error);
    }
}

// Manuelle Aktionen
export async function manualResponseCheck() {
    try {
        const response = await fetch('/api/actions/check-responses', { method: 'POST' });
        const result = await response.json();
        alert('✅ ' + result.message);
        loadCampaigns();
    } catch (error) {
        alert('❌ Fehler: ' + error.message);
    }
}

export async function manualEmailSend() {
    try {
        const response = await fetch('/api/actions/send-emails', { method: 'POST' });
        const result = await response.json();
        alert(`✅ ${result.message}\nE-Mails gesendet: ${result.emails_sent}`);
        loadCampaigns();
    } catch (error) {
        alert('❌ Fehler: ' + error.message);
    }
}

// Config laden und speichern
export async function loadConfig() {
    try {
        const response = await fetch('/api/config');
        const config = await response.json();

        const totalSecs = config.WAIT_SECONDS_BEFORE_NEXT || (config.WAIT_DAYS_BEFORE_NEXT || 3) * 86400;
        document.getElementById('waitDays').value = Math.floor(totalSecs / 86400);
        document.getElementById('waitHours').value = Math.floor((totalSecs % 86400) / 3600);
        document.getElementById('waitMinutes').value = Math.floor((totalSecs % 3600) / 60);
        document.getElementById('waitSeconds').value = totalSecs % 60;
        document.getElementById('checkInterval').value = config.EMAIL_CHECK_INTERVAL_MINUTES || 5;
        document.getElementById('sendInterval').value = config.EMAIL_SEND_INTERVAL_MINUTES || 60;
    } catch (error) {
        console.error('Fehler beim Laden der Config:', error);
    }
}

export async function saveConfig(event) {
    event.preventDefault();

    const d = parseInt(document.getElementById('waitDays').value) || 0;
    const h = parseInt(document.getElementById('waitHours').value) || 0;
    const m = parseInt(document.getElementById('waitMinutes').value) || 0;
    const s = parseInt(document.getElementById('waitSeconds').value) || 0;
    const config = {
        WAIT_SECONDS_BEFORE_NEXT: d * 86400 + h * 3600 + m * 60 + s,
        EMAIL_CHECK_INTERVAL_MINUTES: parseInt(document.getElementById('checkInterval').value),
        EMAIL_SEND_INTERVAL_MINUTES: parseInt(document.getElementById('sendInterval').value)
    };

    try {
        const response = await fetch('/api/config/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config)
        });

        const result = await response.json();
        if (result.success) {
            const restartMsg = result.scheduler_restarted ? ' (Scheduler neu gestartet)' : '';
            alert('✅ Konfiguration gespeichert' + restartMsg);
        } else {
            alert('❌ Fehler: ' + (result.error || 'Unbekannter Fehler'));
        }
    } catch (error) {
        alert('❌ Fehler: ' + error.message);
    }
}

// Kampagne hinzufügen
export async function addCampaign(event) {
    event.preventDefault();

    const csvFile = document.getElementById('csvFile').value.trim();

    try {
        const response = await fetch('/api/campaign/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ csv_file: csvFile })
        });

        const result = await response.json();
        if (result.success) {
            alert(`✅ Kampagne ${result.campaign_id} hinzugefügt`);
            document.getElementById('addCampaignForm').reset();
            loadCampaigns();
        } else {
            alert('❌ Fehler: ' + (result.error || 'Unbekannter Fehler'));
        }
    } catch (error) {
        alert('❌ Fehler: ' + error.message);
    }
}

// ESC-Key Handler für Modals
export function setupModalKeyHandlers() {
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const farbenModal = document.getElementById('farbenModal');
            const settingsModal = document.getElementById('settingsModal');

            if (farbenModal && farbenModal.style.display === 'flex') {
                closeFarbenModal();
            } else if (settingsModal && settingsModal.style.display === 'flex') {
                closeSettings();
            }
        }
    });
}
