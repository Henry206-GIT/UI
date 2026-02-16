/**
 * Campaigns Module
 *
 * Handles campaign list rendering and display including:
 * - Updating and rendering campaign cards
 * - Generating campaign card HTML
 * - Text highlighting for search results
 * - HTML escaping for security
 */

import { setCurrentCampaigns, currentCampaigns, expandedCampaigns, getSchedulerRunning } from './state.js';
import { initTooltips } from './tooltips.js';
import { pauseAutoRefresh, resumeAutoRefresh } from './ui.js';
import { updatePauseReason } from './controls.js';

// Kampagnen-Liste aktualisieren
export function updateCampaignsList(campaigns) {
    setCurrentCampaigns(campaigns); // Store campaigns for search
    console.log('[DEBUG] updateCampaignsList called, campaigns:', campaigns.length);
    renderCampaigns(campaigns);
}

// Render campaigns (with optional search term)
export function renderCampaigns(campaigns, highlightTerm = '') {
    const container = document.getElementById('campaignsList');

    if (campaigns.length === 0) {
        container.innerHTML = '<div class="no-campaigns" role="status">Keine Kampagnen gefunden</div>';
        return;
    }

    // Trenne Kampagnen nach Status
    const notStartedCampaigns = campaigns.filter(c => c.status === 'not_started');
    const activeCampaigns = campaigns.filter(c => c.status === 'active');
    const manualPausedCampaigns = campaigns.filter(c =>
        c.status === 'paused' && c.paused_by === 'Manual pause by user'
    );
    const autoPausedCampaigns = campaigns.filter(c =>
        // Auto-paused: paused but NOT manually paused (includes null/empty paused_by)
        c.status === 'paused' && c.paused_by !== 'Manual pause by user'
    );
    const blacklistedCampaigns = campaigns.filter(c => c.status === 'blacklisted');

    // Render-Funktion für eine Kampagne
    const renderCampaign = campaign => {
        const campaignName = `Kampagne ${campaign.index}`;
        const highlightedName = highlightTerm
            ? highlightText(campaignName, highlightTerm)
            : campaignName;

        // Check if this campaign is expanded
        const isExpanded = expandedCampaigns.has(campaign.index);
        const isOpenClass = isExpanded ? 'is-open' : '';
        const ariaExpanded = isExpanded ? 'true' : 'false';

        // Determine pause type
        const isManualPause = campaign.status === 'paused' && campaign.paused_by === 'Manual pause by user';
        const isAutoPause = campaign.status === 'paused' && campaign.paused_by && campaign.paused_by !== 'Manual pause by user';
        const isNotStarted = campaign.status === 'not_started';
        const isBlacklisted = campaign.status === 'blacklisted';

        let statusClass = campaign.status;
        let statusLabel = 'AKTIV';
        let statusIcon = 'activity';

        if (isNotStarted) {
            statusClass = 'not-started';
            statusLabel = 'NICHT GESTARTET';
            statusIcon = 'hourglass';
        } else if (isBlacklisted) {
            statusClass = 'blacklisted';
            statusLabel = 'BLACKLIST';
            statusIcon = 'x-circle';
        } else if (campaign.status === 'paused') {
            if (isManualPause) {
                statusClass = 'paused-manual';
                statusLabel = 'MANUELL PAUSIERT';
                statusIcon = 'pause';
            } else if (isAutoPause) {
                statusClass = 'paused-auto';
                statusLabel = 'AUTO-PAUSIERT';
                statusIcon = 'alert';
            }
        }

        return `
        <article class="campaign-card ${statusClass} ${isOpenClass}" role="article" aria-label="Kampagne ${campaign.index}" id="campaign-card-${campaign.index}">
            <div class="campaign-header-clickable" onclick="toggleCampaignCard(${campaign.index})" onkeydown="handleCardKeydown(event, ${campaign.index})" role="button" tabindex="0" aria-expanded="${ariaExpanded}" aria-controls="wrapper-${campaign.index}">
                <div class="campaign-title-compact">
                    <svg class="campaign-status-icon" data-doku-element="status-icon" aria-hidden="true" data-tooltip="Status-Icon: ${statusLabel}">
                        <use href="#icon-${statusIcon}"/>
                    </svg>
                    <h3 data-doku-element="campaign-name" data-tooltip="Kampagne ${campaign.index}: ${campaign.csv_file.split('/').pop()}">${highlightedName}</h3>
                    ${campaign.status === 'active' && !getSchedulerRunning() ? `
                        <div class="scheduler-warning-badge" title="Scheduler gestoppt - E-Mails werden nicht versendet" data-tooltip="WARNUNG: Diese Kampagne ist aktiv, aber der Scheduler ist gestoppt - es werden keine E-Mails versendet!">
                            <svg class="icon icon-sm" style="color: var(--color-danger);">
                                <use href="#icon-alert"/>
                            </svg>
                            <span>Scheduler gestoppt</span>
                        </div>
                    ` : ''}

                    <!-- Status-Timer Container: Status-Badge mit E-Mail-Stat daneben, Timer darunter -->
                    <div class="status-timer-container">
                        <!-- Erste Zeile: Status-Badge und E-Mail-Statistik nebeneinander -->
                        <div class="status-badge-row">
                            <span class="status-badge ${statusClass}" data-doku-element="status-badge" role="status" data-tooltip="${
                                isNotStarted ? 'Diese Kampagne wurde noch nicht gestartet' :
                                isBlacklisted ? 'Diese Kampagne ist auf der Blacklist und wird nicht mehr verarbeitet' :
                                isManualPause ? 'Diese Kampagne wurde manuell pausiert' :
                                isAutoPause ? 'Diese Kampagne wurde automatisch pausiert (z.B. durch E-Mail-Antwort)' :
                                'Diese Kampagne ist aktiv und versendet E-Mails'
                            }">
                                ${statusLabel}
                            </span>

                            <!-- E-Mail-Statistik rechts neben Status-Badge -->
                            ${campaign.status !== 'not_started' ? `
                                <div class="campaign-compact-stat" data-tooltip="${campaign.sent} von ${campaign.total} E-Mails wurden versendet (${campaign.progress}%)">
                                    <svg class="icon icon-sm">
                                        <use href="#icon-mail"/>
                                    </svg>
                                    <span class="compact-stat-value">${campaign.sent}/${campaign.total}</span>
                                </div>
                            ` : ''}
                        </div>

                        <!-- Zweite Zeile: Kompakter Timer direkt unter Status-Badge -->
                        ${campaign.status !== 'not_started' ? `
                            <div class="countdown-timer-compact ${campaign.status === 'paused' ? 'timer-paused' : ''} ${isManualPause ? 'timer-manual-pause' : ''} ${isAutoPause ? 'timer-auto-pause' : ''}"
                                 id="timer-compact-${campaign.index}"
                                 data-next-send="${campaign.next_send_time || ''}"
                                 data-status="${campaign.status}"
                                 data-pause-type="${isManualPause ? 'manual' : isAutoPause ? 'auto' : 'none'}"
                                 data-tooltip="Zeit bis zur nächsten E-Mail">
                                <svg class="icon icon-sm timer-icon">
                                    <use href="#icon-hourglass"/>
                                </svg>
                                <span class="timer-text-compact">--:--:--</span>
                            </div>
                        ` : ''}
                    </div>
                </div>
                <svg class="chevron-icon" data-doku-element="chevron" aria-hidden="true" data-tooltip="Klicken um Details ein-/auszublenden">
                    <use href="#icon-chevron-down"/>
                </svg>
            </div>

            <div class="campaign-details-wrapper" id="wrapper-${campaign.index}">
                <div class="campaign-details-container" id="campaign-details-${campaign.index}">
                    <div class="campaign-file" data-doku-element="csv-file" title="${escapeHtml(campaign.csv_file)}" data-tooltip="CSV-Datei mit E-Mail-Adressen für diese Kampagne: ${escapeHtml(campaign.csv_file)}">
                    <svg class="icon icon-sm"><use href="#icon-file"/></svg>
                    ${escapeHtml(campaign.csv_file)}
                </div>

                <div class="campaign-controls">
                    ${campaign.status === 'not_started' ? `
                        <button
                            class="control-button start-button"
                            data-doku-element="primary-action"
                            onclick="event.stopPropagation(); startCampaign(${campaign.index})"
                            aria-label="Kampagne starten"
                            data-tooltip="Kampagne aktivieren und mit dem E-Mail-Versand beginnen">
                            <svg class="icon icon-sm">
                                <use href="#icon-play"/>
                            </svg>
                            Starten
                        </button>
                    ` : `
                        <button
                            class="control-button ${campaign.status === 'active' ? 'pause-button' : 'resume-button'}"
                            data-doku-element="primary-action"
                            onclick="event.stopPropagation(); toggleCampaign(${campaign.index}, '${campaign.status}')"
                            aria-label="${campaign.status === 'active' ? 'Kampagne pausieren' : 'Kampagne fortsetzen'}"
                            data-tooltip="${campaign.status === 'active' ? 'Kampagne manuell pausieren - E-Mails werden nicht mehr versendet' : 'Kampagne fortsetzen und E-Mail-Versand wieder aktivieren'}">
                            <svg class="icon icon-sm">
                                <use href="#icon-${campaign.status === 'active' ? 'pause-circle' : 'play'}"/>
                            </svg>
                            ${campaign.status === 'active' ? 'Pausieren' : 'Fortsetzen'}
                        </button>
                    `}
                    <a href="/campaign/${campaign.index}"
                        class="control-button detail-button"
                        data-doku-element="dashboard-button"
                        onclick="event.stopPropagation()"
                        aria-label="Detailansicht öffnen"
                        data-tooltip="Detailansicht dieser Kampagne öffnen">
                        <svg class="icon icon-sm">
                            <use href="#icon-arrow-up-right-from-square"/>
                        </svg>
                    </a>
                    <button
                        class="control-button doku-button"
                        onclick="event.stopPropagation(); openExplodedView(${campaign.index})"
                        aria-label="UI-Dokumentation öffnen"
                        data-tooltip="Detaillierte Dokumentation aller UI-Elemente dieser Kampagnen-Box anzeigen">
                        <svg class="icon icon-sm">
                            <use href="#icon-alert"/>
                        </svg>
                    </button>
                    ${campaign.status !== 'not_started' ? `
                        <div class="countdown-timer ${campaign.status === 'paused' ? 'timer-paused' : ''} ${isManualPause ? 'timer-manual-pause' : ''} ${isAutoPause ? 'timer-auto-pause' : ''}"
                             data-doku-element="timer"
                             id="timer-${campaign.index}"
                             data-next-send="${campaign.next_send_time || ''}"
                             data-status="${campaign.status}"
                             data-pause-type="${isManualPause ? 'manual' : isAutoPause ? 'auto' : 'none'}"
                             data-tooltip="Zeit bis zur nächsten E-Mail - 00:00:00 bedeutet bereit zum Versand. Eingefrorene Timer bedeuten, dass die Kampagne pausiert ist.">
                            <svg class="icon icon-sm timer-icon">
                                <use href="#icon-hourglass"/>
                            </svg>
                            <span class="timer-text">--:--:--</span>
                        </div>
                        <div class="scheduler-job-timer hidden" id="job-timer-${campaign.index}" data-tooltip="Zeit bis zum nächsten Scheduler-Durchlauf - dann wird diese E-Mail versendet">
                            <svg class="icon icon-sm" style="color: var(--color-primary);">
                                <use href="#icon-clock"/>
                            </svg>
                            <span class="job-timer-text">--:--</span>
                        </div>
                    ` : ''}
                    ${campaign.paused_by === 'Manual pause by user' ? `
                    <div class="pause-reason-container" data-doku-element="pause-reason">
                        <input
                            type="text"
                            class="pause-reason-input"
                            placeholder="Grund für Pausierung..."
                            value="${escapeHtml(campaign.pause_reason || '')}"
                            onfocus="pauseAutoRefresh()"
                            onblur="resumeAutoRefresh(); updatePauseReason(${campaign.index}, this.value)"
                            onchange="updatePauseReason(${campaign.index}, this.value)"
                            onclick="event.stopPropagation()"
                            aria-label="Grund für Pausierung"
                            data-tooltip="Optional: Notiz eintragen, warum diese Kampagne pausiert wurde">
                    </div>
                    ` : ''}
                </div>

                <div class="campaign-progress" data-doku-element="progress" data-tooltip="Fortschritt des E-Mail-Versands für diese Kampagne">
                <div class="progress-bar" role="progressbar" aria-valuenow="${campaign.progress}" aria-valuemin="0" aria-valuemax="100" aria-label="Fortschritt">
                    <div class="progress-fill" style="width: ${campaign.progress}%"></div>
                </div>
                <div class="progress-stats">
                    <span>${campaign.sent} / ${campaign.total} gesendet</span>
                    <span>${campaign.progress}%</span>
                </div>
            </div>

            <div class="campaign-details" data-doku-element="details">
                    <div class="detail-item" data-tooltip="Anzahl der E-Mails, die in dieser Kampagne noch versendet werden müssen">
                        <span class="detail-label">Verbleibend:</span>
                        <span class="detail-value">${campaign.remaining} E-Mails</span>
                    </div>
                    ${campaign.last_sent ? `
                    <div class="detail-item" data-tooltip="Zeitpunkt, wann die letzte E-Mail dieser Kampagne versendet wurde">
                        <span class="detail-label">Letzter Versand:</span>
                        <time class="detail-value" datetime="${campaign.last_sent}">${escapeHtml(campaign.last_sent)}</time>
                    </div>
                    ` : ''}
                    ${campaign.paused_by && campaign.paused_by !== 'Manual pause by user' ? `
                    <div class="detail-item paused-by" data-doku-element="paused-by" role="alert" data-tooltip="Diese Kampagne wurde automatisch pausiert. Grund: ${escapeHtml(campaign.pause_reason || campaign.paused_by)}">
                        <span class="detail-label">
                            <svg class="icon icon-sm"><use href="#icon-alert"/></svg>
                            Pausiert durch:
                        </span>
                        <span class="detail-value">${escapeHtml(campaign.pause_reason || campaign.paused_by)}</span>
                    </div>
                    ` : ''}
                </div>
            </div>
        </div>
        </article>
    `;
    };

    // Baue HTML mit vier Sektionen
    let html = '';

    // If searching, show all results in one section
    if (highlightTerm) {
        html = `
            <div class="campaign-section search-results-section">
                <h3 class="section-header">Suchergebnisse (${campaigns.length})</h3>
                <div class="campaigns-grid">
                    ${campaigns.map(renderCampaign).join('')}
                </div>
            </div>
        `;
    } else {
        // Normal view: separated by status (4 sections)
        // Reihenfolge: Nicht gestartet, Auto-pausiert, Aktiv, Manuell pausiert
        let sectionCount = 0;

        // Sektion 1: Nicht gestartete Kampagnen (Grau)
        if (notStartedCampaigns.length > 0) {
            html += `
                <div class="campaign-section not-started-section">
                    <h3 class="section-header">Nicht gestartete Kampagnen (${notStartedCampaigns.length})</h3>
                    <div class="campaigns-grid">
                        ${notStartedCampaigns.map(renderCampaign).join('')}
                    </div>
                </div>
            `;
            sectionCount++;
        }

        // Trennlinie
        if (sectionCount > 0 && autoPausedCampaigns.length > 0) {
            html += '<div class="section-divider"></div>';
        }

        // Sektion 2: Auto-pausierte Kampagnen
        if (autoPausedCampaigns.length > 0) {
            html += `
                <div class="campaign-section paused-auto-section">
                    <h3 class="section-header">Automatisch pausierte Kampagnen (${autoPausedCampaigns.length})</h3>
                    <div class="campaigns-grid">
                        ${autoPausedCampaigns.map(renderCampaign).join('')}
                    </div>
                </div>
            `;
            sectionCount++;
        }

        // Trennlinie
        if (sectionCount > 0 && activeCampaigns.length > 0) {
            html += '<div class="section-divider"></div>';
        }

        // Sektion 3: Aktive Kampagnen
        if (activeCampaigns.length > 0) {
            html += `
                <div class="campaign-section active-section">
                    <h3 class="section-header">Aktive Kampagnen (${activeCampaigns.length})</h3>
                    <div class="campaigns-grid">
                        ${activeCampaigns.map(renderCampaign).join('')}
                    </div>
                </div>
            `;
            sectionCount++;
        }

        // Trennlinie
        if (sectionCount > 0 && manualPausedCampaigns.length > 0) {
            html += '<div class="section-divider"></div>';
        }

        // Sektion 4: Manuell pausierte Kampagnen
        if (manualPausedCampaigns.length > 0) {
            html += `
                <div class="campaign-section paused-manual-section">
                    <h3 class="section-header">Manuell pausierte Kampagnen (${manualPausedCampaigns.length})</h3>
                    <div class="campaigns-grid">
                        ${manualPausedCampaigns.map(renderCampaign).join('')}
                    </div>
                </div>
            `;
            sectionCount++;
        }

        // Trennlinie
        if (sectionCount > 0 && blacklistedCampaigns.length > 0) {
            html += '<div class="section-divider"></div>';
        }

        // Sektion 5: Blacklist
        if (blacklistedCampaigns.length > 0) {
            html += `
                <div class="campaign-section blacklist-section">
                    <h3 class="section-header">Blacklist (${blacklistedCampaigns.length})</h3>
                    <div class="campaigns-grid">
                        ${blacklistedCampaigns.map(renderCampaign).join('')}
                    </div>
                </div>
            `;
        }
    }

    container.innerHTML = html;

    // Tooltips nach DOM-Update initialisieren
    setTimeout(() => {
        initTooltips();
    }, 100);
}

// HTML escaping for security
export function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}

// Highlight matching text
export function highlightText(text, term) {
    if (!term) return text;
    const regex = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    return text.replace(regex, '<span class="search-highlight">$1</span>');
}
