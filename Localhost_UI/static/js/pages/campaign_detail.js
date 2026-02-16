/**
 * ══════════════════════════════════════════════════════════════════════════════
 * Campaign Detail Page Module
 * ══════════════════════════════════════════════════════════════════════════════
 * Handles detailed view of a single campaign, including:
 * - Campaign status display and monitoring
 * - Email list with filtering
 * - Campaign control actions (start, pause, resume, reset, blacklist)
 * - Real-time countdown timer
 * - Auto-refresh functionality
 */

// ══════════════════════════════════════════════════════════════════════════════
// State Management
// ══════════════════════════════════════════════════════════════════════════════

let campaignData = null;
let filterMode = 'all'; // all | sent | pending
let autoRefreshTimer = null;
let countdownInterval = null;
let currentSeconds = 0;

// ══════════════════════════════════════════════════════════════════════════════
// Utility Functions
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Formatiert verbleibende Zeit in lesbares Format
 * @param {number} seconds - Verbleibende Sekunden
 * @returns {string} Formatierte Zeit
 */
function formatTimeRemaining(seconds) {
    if (seconds === null || seconds === undefined) return '—';
    if (seconds <= 0) return 'Bereit';
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (d > 0) return `${d}d ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

/**
 * Wandelt Status in deutschen Label um
 * @param {string} status - Status-String
 * @returns {string} Deutscher Status-Label
 */
function getStatusLabel(status) {
    const map = { active: 'AKTIV', paused: 'PAUSIERT', not_started: 'NICHT GESTARTET', blacklisted: 'BLACKLIST' };
    return map[status] || status.toUpperCase();
}

/**
 * Wandelt Status in CSS-Klasse um
 * @param {string} status - Status-String
 * @returns {string} CSS-Klasse für Status
 */
function getStatusClass(status) {
    const map = { active: 'active', paused: 'paused', not_started: 'not-started', blacklisted: 'blacklisted' };
    return map[status] || '';
}

/**
 * Escaped HTML-Sonderzeichen für sichere Anzeige
 * @param {string} str - Input-String
 * @returns {string} HTML-escaped String
 */
function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ══════════════════════════════════════════════════════════════════════════════
// Countdown Timer
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Startet einen Countdown-Timer für die nächste E-Mail
 * @param {number} seconds - Startzeit in Sekunden
 */
function startCountdown(seconds) {
    if (countdownInterval) clearInterval(countdownInterval);
    currentSeconds = seconds;
    countdownInterval = setInterval(() => {
        currentSeconds = Math.max(0, currentSeconds - 1);
        const el = document.getElementById('detail-next-send');
        if (el) el.textContent = formatTimeRemaining(currentSeconds);
    }, 1000);
}

// ══════════════════════════════════════════════════════════════════════════════
// Rendering
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Rendert die komplette Detail-Seite
 * @param {Object} d - Kampagnen-Daten vom Server
 */
function renderPage(d) {
    campaignData = d;
    const isActive = d.status === 'active';
    const isPaused = d.status === 'paused';
    const isBlacklisted = d.status === 'blacklisted';
    const isNotStarted = d.status === 'not_started';

    // Filtered emails
    const filteredEmails = d.emails.filter(e => {
        if (filterMode === 'sent') return e.status === 'sent';
        if (filterMode === 'pending') return e.status === 'pending';
        return true;
    });

    const sentCount = d.emails.filter(e => e.status === 'sent').length;
    const pendingCount = d.emails.filter(e => e.status === 'pending').length;

    const schedulerWarning = (isActive && !d.scheduler_running) ? `
        <div class="detail-scheduler-warning">
            <svg class="icon icon-sm"><use href="#icon-alert"/></svg>
            <span>Scheduler gestoppt – E-Mails werden aktuell nicht versendet</span>
        </div>
    ` : '';

    const pauseInfo = (d.paused_by || d.pause_reason) ? `
        <div class="detail-pause-info">
            <strong>Pausiert durch:</strong> ${escapeHtml(d.paused_by || '—')}
            ${d.pause_reason ? `<br><strong>Grund:</strong> ${escapeHtml(d.pause_reason)}` : ''}
        </div>
    ` : '';

    // Action buttons
    let actionButtons = '';
    if (isNotStarted) {
        actionButtons = `
            <button class="control-button start-button" onclick="window.campaignDetail.startCampaign()">
                <svg class="icon icon-sm"><use href="#icon-send"/></svg>
                Starten
            </button>
        `;
    } else if (isActive) {
        actionButtons = `
            <button class="control-button pause-button" onclick="window.campaignDetail.toggleCampaign()">
                <svg class="icon icon-sm"><use href="#icon-pause"/></svg>
                Pausieren
            </button>
        `;
    } else if (isPaused) {
        actionButtons = `
            <button class="control-button resume-button" onclick="window.campaignDetail.toggleCampaign()">
                <svg class="icon icon-sm"><use href="#icon-send"/></svg>
                Fortsetzen
            </button>
            <button class="control-button blacklist-button" onclick="window.campaignDetail.toggleBlacklist()">
                <svg class="icon icon-sm"><use href="#icon-x-circle"/></svg>
                Blacklist
            </button>
        `;
    } else if (isBlacklisted) {
        actionButtons = `
            <button class="control-button blacklist-button blacklisted-active" onclick="window.campaignDetail.toggleBlacklist()">
                <svg class="icon icon-sm"><use href="#icon-check-circle"/></svg>
                Von Blacklist entfernen
            </button>
        `;
    }

    // Reset-Button für alle Status außer not_started
    if (!isNotStarted) {
        actionButtons += `
            <button class="control-button reset-button"
                    onclick="window.campaignDetail.resetCampaign()"
                    data-tooltip="Setzt die Kampagne vollständig zurück (Status, Fortschritt, gesendete E-Mails)">
                <svg class="icon icon-sm"><use href="#icon-refresh"/></svg>
                Zurücksetzen
            </button>
        `;
    }

    // Email rows
    const emailRows = filteredEmails.length === 0
        ? `<tr><td colspan="5" style="text-align:center;color:var(--color-text-muted);padding:var(--space-6)">Keine Einträge</td></tr>`
        : filteredEmails.map(e => `
            <tr>
                <td class="col-index">${e.index}</td>
                <td class="col-email">${escapeHtml(e.email)}</td>
                <td>${escapeHtml(e.name)}</td>
                <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escapeHtml(e.subject)}">${escapeHtml(e.subject)}</td>
                <td>
                    ${e.status === 'sent'
                        ? `<span class="email-status-badge email-status-sent"><svg class="icon" style="width:14px;height:14px"><use href="#icon-check"/></svg> Gesendet</span>`
                        : `<span class="email-status-badge email-status-pending"><svg class="icon" style="width:14px;height:14px"><use href="#icon-clock"/></svg> Ausstehend</span>`
                    }
                </td>
            </tr>
        `).join('');

    document.getElementById('detail-main').innerHTML = `
        <a href="/" class="detail-back-btn">
            <svg class="icon icon-sm"><use href="#icon-arrow-left"/></svg>
            Dashboard
        </a>

        <div class="detail-page-header">
            <h1 class="detail-page-title">
                Kampagne ${d.campaign_id}
                <span class="detail-filename">· ${escapeHtml(d.csv_filename)}</span>
            </h1>
            <span class="status-badge ${getStatusClass(d.status)}">${getStatusLabel(d.status)}</span>
        </div>

        ${schedulerWarning}

        <!-- Status Übersicht -->
        <div class="detail-section">
            <p class="detail-section-title">Status</p>
            <div class="detail-status-grid">
                <div class="detail-stat">
                    <span class="detail-stat-label">Status</span>
                    <span class="detail-stat-value">${getStatusLabel(d.status)}</span>
                </div>
                <div class="detail-stat">
                    <span class="detail-stat-label">Letzte E-Mail</span>
                    <span class="detail-stat-value ${d.last_sent ? '' : 'muted'}">${d.last_sent || 'Noch keine'}</span>
                </div>
                <div class="detail-stat">
                    <span class="detail-stat-label">Nächste E-Mail</span>
                    <span class="detail-stat-value ${d.next_send_time ? '' : 'muted'}" id="detail-next-send">
                        ${d.time_remaining_seconds !== null && d.time_remaining_seconds !== undefined
                            ? formatTimeRemaining(d.time_remaining_seconds)
                            : '—'}
                    </span>
                </div>
                <div class="detail-stat">
                    <span class="detail-stat-label">CSV-Datei</span>
                    <span class="detail-stat-value" style="font-size:var(--font-size-sm);word-break:break-all">${escapeHtml(d.csv_filename)}</span>
                </div>
            </div>
            ${pauseInfo}
        </div>

        <!-- Fortschritt -->
        <div class="detail-section">
            <p class="detail-section-title">Fortschritt</p>
            <div class="detail-progress-bar-wrapper">
                <div class="detail-progress-bar-track">
                    <div class="detail-progress-bar-fill" style="width:${d.progress}%"></div>
                </div>
                <div class="detail-progress-labels">
                    <span><strong>${d.sent}</strong> von <strong>${d.total}</strong> gesendet</span>
                    <span class="detail-progress-pct">${d.progress}%</span>
                </div>
            </div>
            <div style="font-size:var(--font-size-sm);color:var(--color-text-secondary);margin-top:var(--space-2)">
                <span style="color:var(--color-text-muted)">Noch ausstehend:</span>
                <strong style="color:var(--color-text-primary)">${d.remaining}</strong>
            </div>
        </div>

        <!-- E-Mail Übersicht -->
        <div class="detail-section">
            <p class="detail-section-title">E-Mail Übersicht</p>
            <div class="table-controls">
                <button class="table-filter-btn ${filterMode === 'all' ? 'active' : ''}" onclick="window.campaignDetail.setFilter('all')">Alle (${d.total})</button>
                <button class="table-filter-btn ${filterMode === 'sent' ? 'active' : ''}" onclick="window.campaignDetail.setFilter('sent')">Gesendet (${sentCount})</button>
                <button class="table-filter-btn ${filterMode === 'pending' ? 'active' : ''}" onclick="window.campaignDetail.setFilter('pending')">Ausstehend (${pendingCount})</button>
                <span class="table-count">${filteredEmails.length} Einträge</span>
            </div>
            <div class="email-table-wrapper">
                <table class="email-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>E-Mail</th>
                            <th>Name</th>
                            <th>Betreff</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody id="email-tbody">${emailRows}</tbody>
                </table>
            </div>
        </div>

        <!-- Aktionen -->
        <div class="detail-section">
            <p class="detail-section-title">Aktionen</p>
            <div class="detail-actions" id="detail-actions">
                ${actionButtons}
            </div>
        </div>
    `;

    // Countdown-Timer starten falls aktiv
    if (d.time_remaining_seconds > 0 && !isPaused && !isNotStarted) {
        startCountdown(d.time_remaining_seconds);
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// Data Loading
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Lädt Kampagnendaten vom Server
 */
async function loadData() {
    try {
        const response = await fetch(`/api/campaign/${window.CAMPAIGN_ID}/detail`);
        if (!response.ok) {
            if (response.status === 404) {
                document.getElementById('detail-main').innerHTML =
                    '<div class="detail-error">Kampagne nicht gefunden. <a href="/">Zurück zum Dashboard</a></div>';
                return;
            }
            throw new Error(`HTTP ${response.status}`);
        }
        const data = await response.json();
        renderPage(data);
    } catch (err) {
        console.error('Fehler beim Laden:', err);
        if (!campaignData) {
            document.getElementById('detail-main').innerHTML =
                `<div class="detail-error">Fehler beim Laden der Daten: ${err.message}<br><a href="/">Zurück zum Dashboard</a></div>`;
        }
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// Filter Management
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Setzt den aktiven Filter für E-Mail-Tabelle
 * @param {string} mode - Filter-Modus ('all', 'sent', 'pending')
 */
function setFilter(mode) {
    filterMode = mode;
    if (campaignData) renderPage(campaignData);
}

// ══════════════════════════════════════════════════════════════════════════════
// Campaign Actions
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Startet eine Kampagne
 */
async function startCampaign() {
    try {
        const r = await fetch(`/api/campaign/${window.CAMPAIGN_ID}/start`, { method: 'POST' });
        const d = await r.json();
        if (d.success) await loadData();
        else alert('Fehler: ' + (d.error || 'Unbekannt'));
    } catch (e) { alert('Netzwerkfehler'); }
}

/**
 * Pausiert/Fortsetzt eine Kampagne
 */
async function toggleCampaign() {
    try {
        const r = await fetch(`/api/campaign/${window.CAMPAIGN_ID}/toggle`, { method: 'POST' });
        const d = await r.json();
        if (d.success) await loadData();
        else alert('Fehler: ' + (d.error || 'Unbekannt'));
    } catch (e) { alert('Netzwerkfehler'); }
}

/**
 * Fügt Kampagne zur Blacklist hinzu oder entfernt sie
 */
async function toggleBlacklist() {
    const action = campaignData?.status === 'blacklisted' ? 'von der Blacklist entfernen' : 'zur Blacklist hinzufügen';
    if (!confirm(`Kampagne ${action}?`)) return;
    try {
        const r = await fetch(`/api/campaign/${window.CAMPAIGN_ID}/blacklist`, { method: 'POST' });
        const d = await r.json();
        if (d.success) await loadData();
        else alert('Fehler: ' + (d.error || 'Unbekannt'));
    } catch (e) { alert('Netzwerkfehler'); }
}

/**
 * Setzt eine Kampagne vollständig zurück
 */
async function resetCampaign() {
    const campaignName = campaignData?.csv_filename || `Kampagne ${window.CAMPAIGN_ID}`;

    // Bestätigungs-Dialog
    if (!confirm(`⚠️ ACHTUNG: Kampagne "${campaignName}" wirklich zurücksetzen?\n\n` +
                 `Dies löscht ALLE Fortschritte:\n` +
                 `• Status wird auf "Nicht gestartet" gesetzt\n` +
                 `• Alle gesendeten E-Mails werden zurückgesetzt\n` +
                 `• Empfangene Antworten werden gelöscht\n\n` +
                 `Diese Aktion kann NICHT rückgängig gemacht werden!\n\n` +
                 `Fortfahren?`)) {
        return;
    }

    try {
        const r = await fetch(`/api/campaign/${window.CAMPAIGN_ID}/reset`, {
            method: 'POST'
        });
        const d = await r.json();

        if (d.success) {
            await loadData(); // Daten neu laden
            alert('✓ Kampagne erfolgreich zurückgesetzt');
        } else {
            alert('Fehler: ' + (d.error || 'Unbekannt'));
        }
    } catch (e) {
        alert('Netzwerkfehler beim Zurücksetzen');
        console.error(e);
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// Auto-Refresh
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Startet Auto-Refresh alle 10 Sekunden
 */
function startAutoRefresh() {
    autoRefreshTimer = setInterval(loadData, 10000);
}

// ══════════════════════════════════════════════════════════════════════════════
// SVG Icons Loading
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Lädt SVG Icons inline
 */
function loadSVGIcons() {
    fetch('/static/icons.svg')
        .then(r => r.text())
        .then(svg => {
            document.getElementById('svg-placeholder').innerHTML = svg;
        });
}

// ══════════════════════════════════════════════════════════════════════════════
// Initialization
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Initialisiert die Detail-Seite
 */
function init() {
    loadSVGIcons();
    loadData().then(() => startAutoRefresh());
}

// ══════════════════════════════════════════════════════════════════════════════
// Public API Export
// ══════════════════════════════════════════════════════════════════════════════

// Exportiere Funktionen für globalen Zugriff (für onclick-Handler im HTML)
window.campaignDetail = {
    startCampaign,
    toggleCampaign,
    toggleBlacklist,
    resetCampaign,
    setFilter
};

// Auto-init when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
