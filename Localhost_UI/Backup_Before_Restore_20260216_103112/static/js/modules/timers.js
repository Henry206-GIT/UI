/**
 * Timers Module
 *
 * Manages countdown timers for campaigns including:
 * - Formatting time displays
 * - Updating timer countdown values
 * - Starting and stopping timer updates
 * - Managing timer visual states
 */

import { getSchedulerRunning, nextJobSeconds, setNextJobSeconds, campaignTimers, currentCampaigns } from './state.js';

// ===== COUNTDOWN TIMER =====
let timerInterval = null;

// Hilfsfunktion: Sekunden in lesbaren String umwandeln
export function formatSeconds(secs) {
    if (secs <= 0) return '00:00:00';
    const d = Math.floor(secs / 86400);
    const h = Math.floor((secs % 86400) / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (d > 0) {
        return `${d}d ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function updateCountdownTimers() {
    // Job-Timer nur herunterzählen wenn Scheduler läuft
    if (getSchedulerRunning() && nextJobSeconds !== null && nextJobSeconds > 0) {
        setNextJobSeconds(nextJobSeconds - 1);
    }

    // Update beide Timer-Typen: normal (ausgeklappt) und compact (eingeklappt)
    const timers = document.querySelectorAll('.countdown-timer, .countdown-timer-compact');

    timers.forEach(timer => {
        // Extrahiere Campaign-Index aus ID (funktioniert für timer-X und timer-compact-X)
        const campaignIndex = parseInt(timer.id.replace('timer-compact-', '').replace('timer-', ''));
        const isCompact = timer.id.includes('timer-compact-');

        // Hole Status aus currentCampaigns statt DOM (authoritative Quelle)
        const campaign = currentCampaigns.find(c => c.index === campaignIndex);
        const status = campaign ? campaign.status : timer.getAttribute('data-status');
        const pauseType = campaign && campaign.paused_by === 'Manual pause by user' ? 'manual' :
                         campaign && campaign.paused_by && campaign.paused_by !== 'Manual pause by user' ? 'auto' :
                         timer.getAttribute('data-pause-type');

        // Wähle den richtigen Timer-Text basierend auf compact/normal
        const timerText = timer.querySelector(isCompact ? '.timer-text-compact' : '.timer-text');

        if (!timerText) return;

        // Blacklisted
        if (status === 'blacklisted') {
            timerText.textContent = '--:--:--';
            timer.classList.remove('timer-ready');
            timer.classList.add('timer-frozen', 'timer-blacklisted');
            return;
        }

        // Auto-pausiert (Fehler beim Senden o.ä.)
        if (pauseType === 'auto') {
            timerText.textContent = '--:--:--';
            timer.classList.remove('timer-ready');
            timer.classList.add('timer-frozen');
            return;
        }

        // Sekunden vom Backend holen (authoritative Quelle)
        const secs = campaignTimers.get(campaignIndex);

        // null = noch nie gesendet = sofort bereit
        if (secs === null || secs === undefined) {
            timerText.textContent = '00:00:00';
            if (!getSchedulerRunning() || status === 'paused') {
                timer.classList.add('timer-frozen');
                timer.classList.remove('timer-ready');
            } else {
                timer.classList.add('timer-ready');
                timer.classList.remove('timer-frozen');
            }
            return;
        }

        // Manuell pausiert oder Scheduler gestoppt: eingefroren anzeigen
        if (pauseType === 'manual' || status === 'paused' || (status === 'active' && !getSchedulerRunning())) {
            timerText.textContent = secs <= 0 ? '00:00:00' : formatSeconds(secs);
            if (secs <= 0) timer.classList.add('timer-ready');
            else timer.classList.remove('timer-ready');
            timer.classList.add('timer-frozen');
            return;
        }

        // Aktiv UND Scheduler läuft: Countdown läuft
        if (secs <= 0) {
            timerText.textContent = '00:00:00';
            timer.classList.add('timer-ready');
            timer.classList.remove('timer-frozen');
        } else {
            // Nur lokal runterzählen wenn Scheduler läuft
            if (getSchedulerRunning()) {
                campaignTimers.set(campaignIndex, secs - 1);
            }
            timerText.textContent = formatSeconds(secs);
            timer.classList.remove('timer-ready', 'timer-frozen');
        }

        // Job-Timer: nur anzeigen wenn Haupt-Timer 00:00:00, aktiv, Scheduler läuft
        const jobTimer = document.getElementById(`job-timer-${campaignIndex}`);
        if (jobTimer) {
            const isReady = timerText.textContent === '00:00:00';
            if (isReady && status === 'active' && getSchedulerRunning() && nextJobSeconds !== null) {
                jobTimer.classList.remove('hidden');
                const jobTimerText = jobTimer.querySelector('.job-timer-text');
                if (jobTimerText) {
                    const mins = Math.floor(nextJobSeconds / 60);
                    const s = nextJobSeconds % 60;
                    jobTimerText.textContent = `→ ${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
                }
            } else {
                jobTimer.classList.add('hidden');
            }
        }
    });
}

export function startTimerUpdates() {
    // Initial update
    updateCountdownTimers();

    // Update every second
    if (timerInterval) {
        clearInterval(timerInterval);
    }
    timerInterval = setInterval(updateCountdownTimers, 1000);
}

export function stopTimerUpdates() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}
