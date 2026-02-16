/**
 * Focus-Dokumentation – Hover-basiertes Dokumentations-Overlay
 *
 * Zeigt links die originale Kampagnen-Box 1:1 und rechts eine
 * fixierte Erklär-Box. Beim Hovern über ein UI-Element erscheinen:
 *   – ein Highlight-Rahmen um das gehöverte Element
 *   – eine L-förmige SVG-Verbindungslinie in der Akzentfarbe
 *   – die ausgefüllte Erklär-Box mit farbigem Header
 * Beim Verlassen (MouseLeave) werden Linie und Box sanft ausgeblendet.
 *
 * Farb-Vererbung: aktiv → success, manuell pausiert → warning,
 * auto pausiert → danger, neutrale Elemente → neutral/primary.
 */

import { currentCampaigns, getSchedulerRunning } from './state.js';
import { escapeHtml } from './campaigns.js';

// ─────────────────────────────────────────────────────────────────
// Modul-interner Zustand
// ─────────────────────────────────────────────────────────────────
let hideTimer       = null;   // Debounce-Timer für das Ausblenden
let isDocVisible    = false;  // Ob die Doc-Box gerade sichtbar ist
let currentFocusEl  = null;   // Das aktuell gehöverte Element

// ─────────────────────────────────────────────────────────────────
// Annotation-Definitionen: Element-ID → Label, Icon, Farbe, Text
// ─────────────────────────────────────────────────────────────────

const ANNOTATIONS = {
    'status-icon': {
        label: 'Status-Icon',
        icon:  'activity',
        colorKey: 'status',
        description: (c, s) => ({
            active:
                'Puls-Symbol in der Status-Akzentfarbe. Zeigt auf einen Blick: diese Kampagne ist live und versendet E-Mails gemäß Zeitplan.',
            'paused-manual':
                'Pause-Symbol in Orange. Zeigt: der Nutzer hat diese Kampagne manuell angehalten. Kein automatischer Versand bis zum manuellen Fortsetzen.',
            'paused-auto':
                'Alarm-Symbol in Rot. Das System hat die Kampagne automatisch gestoppt – z.B. weil eine E-Mail-Antwort eingegangen ist, die manuelle Prüfung erfordert.',
        })[s] || 'Status-Symbol der Kampagne.',
    },

    'campaign-name': {
        label: 'Kampagnen-Name',
        icon:  'file',
        colorKey: 'primary',
        description: (c) =>
            `Eindeutiger Name der Kampagne basierend auf dem internen Index ${c.index}. Dieser Bezeichner wird im gesamten Dashboard und in Log-Ausgaben verwendet.`,
    },

    'status-badge': {
        label: 'Status-Badge',
        icon:  'alert',
        colorKey: 'status',
        description: (c, s) => ({
            active:
                '"AKTIV" – Kampagne läuft. E-Mails werden planmäßig versendet. Der Fortschrittsbalken und der Countdown-Timer sind aktiv.',
            'paused-manual':
                '"MANUELL PAUSIERT" – Kampagne wurde durch den Nutzer angehalten. Alle Timer sind eingefroren. Reaktivierung via "Fortsetzen"-Button.',
            'paused-auto':
                '"AUTO-PAUSIERT" – System hat die Kampagne automatisch gestoppt. Grund ist in der Detailzeile unten angegeben. Manuell fortzusetzen.',
        })[s] || 'Aktueller Betriebs-Status der Kampagne.',
    },

    'chevron': {
        label: 'Aufklapp-Pfeil',
        icon:  'arrow-right',
        colorKey: 'neutral',
        description: () =>
            'Klappt die Detailansicht der Box auf oder zu. Alternativ auf die gesamte Kopfzeile klicken. Im Dokumentations-Overlay ist die Box immer geöffnet.',
    },

    'csv-file': {
        label: 'CSV-Quelldatei',
        icon:  'file',
        colorKey: 'neutral',
        description: (c) =>
            `Pfad zur CSV-Datei, aus der Kontakte und E-Mail-Adressen für diese Kampagne geladen werden.\n\nDatei: ${escapeHtml(c.csv_file)}`,
    },

    'primary-action': {
        label: 'Aktions-Button',
        icon:  'send',
        colorKey: 'status',
        description: (c, s) => ({
            active:
                '"Pausieren" – Stoppt den Versand sofort und wechselt den Status auf "Manuell Pausiert". Alle laufenden Versandzyklen werden abgeschlossen.',
            'paused-manual':
                '"Fortsetzen" – Reaktiviert die Kampagne und setzt den Countdown-Timer fort. Die Kampagne wechselt zurück in den Status "Aktiv".',
            'paused-auto':
                '"Fortsetzen" – Hebt die System-Pause auf. Die Kampagne wechselt in den Status "Aktiv" und versendet beim nächsten Zyklus.',
        })[s] || 'Steuert den Versandstatus der Kampagne.',
    },

    'dashboard-button': {
        label: 'Dashboard-Button',
        icon:  'arrow-up-right-from-square',
        colorKey: 'neutral',
        description: () =>
            'Öffnet die vollständige Kampagnen-Detailseite mit Versandverlauf, Statistiken, Kontaktliste und erweiterten Konfigurationsoptionen. Öffnet in der gleichen Registerkarte.',
    },

    'timer': {
        label: 'Countdown-Timer',
        icon:  'hourglass',
        colorKey: 'status',
        description: (c, s) => ({
            active:
                'Zeigt die Zeit bis zur nächsten geplanten E-Mail im Format HH:MM:SS. "00:00:00" bedeutet: bereit für sofortigen Versand beim nächsten Scheduler-Durchlauf.',
            'paused-manual':
                'Timer ist eingefroren (gestrichelter Rahmen). Kein automatischer Versand, solange die Kampagne pausiert ist. Der Wert bleibt bis zur Reaktivierung bestehen.',
            'paused-auto':
                'Timer rot hinterlegt: System-Pause aktiv. Der Timer läuft nicht weiter. Ursache der Pause in der Detailzeile unten ersichtlich.',
        })[s] || 'Countdown bis zur nächsten geplanten E-Mail.',
    },

    'progress': {
        label: 'Fortschrittsbalken',
        icon:  'chart',
        colorKey: 'status',
        description: (c) =>
            `Visueller Fortschritt des E-Mail-Versands dieser Kampagne.\n\nVersendet: ${c.sent} von ${c.total} E-Mails (${c.progress}%)\nNoch ausstehend: ${c.remaining} E-Mails`,
    },

    'details': {
        label: 'Metadaten-Bereich',
        icon:  'mail',
        colorKey: 'neutral',
        description: (c) =>
            `Zusätzliche Informationen zur Kampagne: verbleibende E-Mails (${c.remaining}) und Zeitstempel des zuletzt versendeten E-Mails.${c.last_sent ? '\n\nLetzter Versand: ' + escapeHtml(c.last_sent) : ''}`,
    },

    'pause-reason': {
        label: 'Pausierungs-Notiz',
        icon:  'file',
        colorKey: 'status',
        description: () =>
            'Optionales Freitextfeld für eine persönliche Notiz zum Grund der manuellen Pausierung.\n\nDer Inhalt wird automatisch gespeichert und bleibt beim nächsten Öffnen erhalten. Verlässt das Eingabefeld den Fokus, wird der Text sofort persistiert.',
    },

    'paused-by': {
        label: 'Auto-Pause Grund',
        icon:  'alert',
        colorKey: 'status',
        description: (c) =>
            `Vom System ermittelter Grund für die automatische Pausierung.\n\nGrund: ${escapeHtml(c.pause_reason || c.paused_by || '–')}\n\nNach Prüfung des Grundes kann die Kampagne manuell fortgesetzt werden.`,
    },
};

// ─────────────────────────────────────────────────────────────────
// Status-Farb-Mapping (CSS-Variablen)
// ─────────────────────────────────────────────────────────────────

const STATUS_COLOR_VAR = {
    active:          'var(--color-success)',
    'paused-manual': 'var(--color-warning)',
    'paused-auto':   'var(--color-danger)',
};

const STATUS_BG_VAR = {
    active:          'var(--color-success-bg)',
    'paused-manual': 'var(--color-warning-bg)',
    'paused-auto':   'var(--color-danger-bg)',
};

const COLOR_KEY_MAP = {
    status:  null,
    primary: 'var(--color-primary)',
    neutral: 'var(--color-neutral)',
};

const COLOR_KEY_BG_MAP = {
    status:  null,
    primary: 'var(--bg-subtle)',
    neutral: 'var(--bg-subtle)',
};

// ─────────────────────────────────────────────────────────────────
// Öffentliche API
// ─────────────────────────────────────────────────────────────────

export function openExplodedView(campaignIndex) {
    const campaign = currentCampaigns.find(c => c.index === campaignIndex);
    if (!campaign) {
        console.warn('[ExplodedView] Campaign not found:', campaignIndex);
        return;
    }

    let overlay = document.getElementById('exploded-view-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'exploded-view-overlay';
        overlay.className = 'exploded-view-overlay hidden';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Dokumentationsansicht');
        document.body.appendChild(overlay);
    }

    // Modul-Zustand zurücksetzen
    isDocVisible   = false;
    currentFocusEl = null;
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }

    renderExplodedView(overlay, campaign);
    overlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    // Escape-Taste zum Schließen
    const handler = (e) => {
        if (e.key === 'Escape') {
            closeExplodedView();
            document.removeEventListener('keydown', handler);
        }
    };
    document.addEventListener('keydown', handler);
}

export function closeExplodedView() {
    const overlay = document.getElementById('exploded-view-overlay');
    if (overlay) overlay.classList.add('hidden');
    document.body.style.overflow = '';

    // Zustand bereinigen
    isDocVisible   = false;
    currentFocusEl = null;
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
}

// ─────────────────────────────────────────────────────────────────
// Status-Hilfsfunktion
// ─────────────────────────────────────────────────────────────────

function getStatusInfo(campaign) {
    const isManualPause = campaign.status === 'paused' && campaign.paused_by === 'Manual pause by user';
    const isAutoPause   = campaign.status === 'paused' && campaign.paused_by && campaign.paused_by !== 'Manual pause by user';
    const isActive      = campaign.status === 'active';

    let statusClass = 'active';
    let statusLabel = 'AKTIV';
    let statusIcon  = 'activity';

    if (isManualPause) { statusClass = 'paused-manual'; statusLabel = 'MANUELL PAUSIERT'; statusIcon = 'pause';    }
    else if (isAutoPause) { statusClass = 'paused-auto';   statusLabel = 'AUTO-PAUSIERT';    statusIcon = 'alert';    }

    return { statusClass, statusLabel, statusIcon, isActive, isManualPause, isAutoPause };
}

// ─────────────────────────────────────────────────────────────────
// Render: Overlay-Struktur aufbauen
// ─────────────────────────────────────────────────────────────────

function renderExplodedView(overlay, campaign) {
    const { statusClass, statusLabel } = getStatusInfo(campaign);

    overlay.innerHTML = `
        <div class="ev-container" role="document">
            <div class="ev-header">
                <div class="ev-header-left">
                    <span class="ev-badge ${statusClass}">${statusLabel}</span>
                    <h2 class="ev-title">Dokumentation – Kampagne ${campaign.index}</h2>
                </div>
                <button class="ev-close-btn"
                        onclick="closeExplodedView()"
                        aria-label="Schließen"
                        title="Schließen (Esc)">×</button>
            </div>

            <div class="ev-body" id="ev-body">

                <!-- Linke Spalte: Originale Kampagnen-Box -->
                <div class="ev-left-panel" id="ev-left-panel">
                    <div class="ev-panel-label">Original-Box</div>
                    <div class="ev-card-wrapper" id="ev-card-wrapper">
                        ${buildCardHtml(campaign, statusClass, statusLabel)}
                    </div>
                </div>

                <!-- Lücke für SVG-Linien -->
                <div class="ev-gap" id="ev-gap"></div>

                <!-- Rechte Spalte: Fixierte Erklär-Box -->
                <div class="ev-right-panel" id="ev-right-panel">
                    <div class="ev-panel-label">Dokumentation</div>
                    <div class="ev-doc-stage" id="ev-doc-stage">

                        <!-- Hint (Initial-Zustand) -->
                        <div class="ev-doc-hint" id="ev-doc-hint" aria-hidden="true">
                            <div class="ev-hint-inner">
                                <div class="ev-hint-arrow">←</div>
                                <p class="ev-hint-text">
                                    Bewege die Maus über ein Element<br>in der Kampagnen-Box
                                </p>
                            </div>
                        </div>

                        <!-- Erklär-Box (erscheint beim Hover) -->
                        <div class="ev-doc-box" id="ev-doc-box" aria-live="polite">
                            <div class="ev-doc-header" id="ev-doc-header">
                                <svg class="icon" id="ev-doc-icon" aria-hidden="true">
                                    <use id="ev-doc-icon-use" href="#icon-alert"/>
                                </svg>
                                <span id="ev-doc-label"></span>
                            </div>
                            <div class="ev-doc-body">
                                <p class="ev-doc-description" id="ev-doc-description"></p>
                            </div>
                        </div>

                    </div>
                </div>

                <!-- SVG Overlay für Verbindungslinien -->
                <svg class="ev-lines-svg" id="ev-lines-svg"
                     xmlns="http://www.w3.org/2000/svg"
                     aria-hidden="true">
                    <g id="ev-line-group" class="ev-line-group">
                        <path id="ev-line-path"
                              fill="none"
                              stroke-width="1.5"
                              stroke-dasharray="5 3"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke="currentColor"/>
                        <circle id="ev-dot-src" r="3.5"/>
                        <circle id="ev-dot-dst" r="3.5"/>
                    </g>
                </svg>

            </div>
        </div>
    `;

    // Hover-Listener nach erstem Paint anbringen
    requestAnimationFrame(() => {
        initSvgSize();
        attachHoverListeners(campaign, statusClass);
    });
}

// ─────────────────────────────────────────────────────────────────
// Kampagnen-Karte für die linke Spalte generieren
// ─────────────────────────────────────────────────────────────────

function buildCardHtml(campaign, statusClass, statusLabel) {
    const { statusIcon, isActive, isManualPause, isAutoPause } = getStatusInfo(campaign);

    const actionBtn = isActive
        ? `<button class="control-button pause-button ev-no-action"
                   data-doku-element="primary-action">
               <svg class="icon icon-sm"><use href="#icon-pause-circle"/></svg>
               Pausieren
           </button>`
        : `<button class="control-button resume-button ev-no-action"
                   data-doku-element="primary-action">
               <svg class="icon icon-sm"><use href="#icon-play"/></svg>
               Fortsetzen
           </button>`;

    const timerCls  = isManualPause ? 'timer-paused timer-manual-pause'
                    : isAutoPause   ? 'timer-paused timer-auto-pause'
                    : '';
    const timerText = isActive        ? '00:02:34'
                    : isManualPause   ? '— PAUSIERT —'
                    : '— AUTO-PAUSE —';

    const pauseReasonHtml = isManualPause ? `
        <div class="pause-reason-container" data-doku-element="pause-reason">
            <input type="text"
                   class="pause-reason-input"
                   value="${escapeHtml(campaign.pause_reason || '')}"
                   placeholder="Grund für Pausierung..."
                   readonly tabindex="-1">
        </div>` : '';

    const pausedByHtml = (isAutoPause && campaign.paused_by) ? `
        <div class="detail-item paused-by" role="alert" data-doku-element="paused-by">
            <span class="detail-label">
                <svg class="icon icon-sm"><use href="#icon-alert"/></svg>
                Pausiert durch:
            </span>
            <span class="detail-value">${escapeHtml(campaign.pause_reason || campaign.paused_by)}</span>
        </div>` : '';

    const lastSentHtml = campaign.last_sent ? `
        <div class="detail-item">
            <span class="detail-label">Letzter Versand:</span>
            <span class="detail-value">${escapeHtml(campaign.last_sent)}</span>
        </div>` : '';

    const schedulerBadge = (campaign.status === 'active' && !getSchedulerRunning()) ? `
        <div class="scheduler-warning-badge">
            <svg class="icon icon-sm" style="color:var(--color-danger);">
                <use href="#icon-alert"/>
            </svg>
            <span>Scheduler gestoppt</span>
        </div>` : '';

    return `
        <article class="campaign-card ${statusClass} is-open ev-card-preview"
                 id="ev-campaign-card"
                 aria-label="Kampagne ${campaign.index} (Vorschau)">

            <div class="campaign-header-clickable ev-no-action">
                <div class="campaign-title-compact">
                    <svg class="campaign-status-icon"
                         data-doku-element="status-icon"
                         aria-hidden="true">
                        <use href="#icon-${statusIcon}"/>
                    </svg>
                    <h3 data-doku-element="campaign-name">Kampagne ${campaign.index}</h3>
                    ${schedulerBadge}
                    <span class="status-badge ${statusClass}"
                          data-doku-element="status-badge"
                          role="status">
                        ${statusLabel}
                    </span>
                </div>
                <svg class="chevron-icon" data-doku-element="chevron" aria-hidden="true">
                    <use href="#icon-chevron-down"/>
                </svg>
            </div>

            <div class="campaign-details-wrapper"
                 style="grid-template-rows:1fr;margin-top:16px;">
                <div class="campaign-details-container">

                    <div class="campaign-file" data-doku-element="csv-file">
                        <svg class="icon icon-sm"><use href="#icon-file"/></svg>
                        ${escapeHtml(campaign.csv_file)}
                    </div>

                    <div class="campaign-controls">
                        ${actionBtn}
                        <a href="#"
                           class="control-button detail-button ev-no-action"
                           data-doku-element="dashboard-button"
                           tabindex="-1"
                           onclick="return false;">
                            <svg class="icon icon-sm">
                                <use href="#icon-arrow-up-right-from-square"/>
                            </svg>
                        </a>
                        <div class="countdown-timer ${timerCls}"
                             data-doku-element="timer">
                            <svg class="icon icon-sm timer-icon">
                                <use href="#icon-hourglass"/>
                            </svg>
                            <span class="timer-text">${timerText}</span>
                        </div>
                        ${pauseReasonHtml}
                    </div>

                    <div class="campaign-progress" data-doku-element="progress">
                        <div class="progress-bar"
                             role="progressbar"
                             aria-valuenow="${campaign.progress}"
                             aria-valuemin="0" aria-valuemax="100">
                            <div class="progress-fill"
                                 style="width:${campaign.progress}%"></div>
                        </div>
                        <div class="progress-stats">
                            <span>${campaign.sent} / ${campaign.total} gesendet</span>
                            <span>${campaign.progress}%</span>
                        </div>
                    </div>

                    <div class="campaign-details" data-doku-element="details">
                        <div class="detail-item">
                            <span class="detail-label">Verbleibend:</span>
                            <span class="detail-value">${campaign.remaining} E-Mails</span>
                        </div>
                        ${lastSentHtml}
                        ${pausedByHtml}
                    </div>

                </div>
            </div>
        </article>
    `;
}

// ─────────────────────────────────────────────────────────────────
// SVG-Größe an ev-body anpassen
// ─────────────────────────────────────────────────────────────────

function initSvgSize() {
    const svg    = document.getElementById('ev-lines-svg');
    const evBody = document.getElementById('ev-body');
    if (!svg || !evBody) return;

    const w = evBody.offsetWidth;
    const h = evBody.offsetHeight;
    svg.setAttribute('width',   w);
    svg.setAttribute('height',  h);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
}

// ─────────────────────────────────────────────────────────────────
// Hover-Listener auf alle annotierbaren Elemente
// ─────────────────────────────────────────────────────────────────

function attachHoverListeners(campaign, statusClass) {
    const cardWrapper = document.getElementById('ev-card-wrapper');
    if (!cardWrapper) return;

    // Klicks auf der gesamten Karte unterdrücken (nur in der Preview)
    cardWrapper.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
    }, true);

    const elements = cardWrapper.querySelectorAll('[data-doku-element]');

    elements.forEach(el => {
        el.addEventListener('mouseenter', () => {
            cancelHideTimer();
            const key = el.getAttribute('data-doku-element');
            showElementDoc(el, key, campaign, statusClass);
        });

        el.addEventListener('mouseleave', () => {
            scheduleHide();
        });
    });

    // Verstecken, wenn Maus die gesamte Karte verlässt
    cardWrapper.addEventListener('mouseleave', () => {
        scheduleHide();
    });
}

// ─────────────────────────────────────────────────────────────────
// Debounce-Helfer
// ─────────────────────────────────────────────────────────────────

function scheduleHide() {
    hideTimer = setTimeout(() => {
        hideElementDoc();
        hideTimer = null;
    }, 60);  // 60ms Toleranz für das Wechseln zwischen Elementen
}

function cancelHideTimer() {
    if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
    }
}

// ─────────────────────────────────────────────────────────────────
// Erklär-Box anzeigen + SVG-Linie zeichnen
// ─────────────────────────────────────────────────────────────────

function showElementDoc(el, key, campaign, statusClass) {
    const def = ANNOTATIONS[key];
    if (!def) return;

    // Akzentfarbe bestimmen
    const colorVar = def.colorKey === 'status' ? STATUS_COLOR_VAR[statusClass] || 'var(--color-neutral)'
                   : COLOR_KEY_MAP[def.colorKey] || 'var(--color-neutral)';
    const bgVar    = def.colorKey === 'status' ? STATUS_BG_VAR[statusClass]    || 'var(--bg-subtle)'
                   : COLOR_KEY_BG_MAP[def.colorKey] || 'var(--bg-subtle)';

    const computedColor = resolveColor(colorVar);

    // CSS-Variable für das Highlight-Outline auf dem Element setzen
    applyElementHighlight(el, computedColor, colorVar);

    // Doc-Box-Inhalt aktualisieren
    updateDocBoxContent(def, key, campaign, statusClass, colorVar, bgVar, computedColor);

    // SVG-Linie zeichnen
    drawLine(el, computedColor);

    // Sichtbar machen (falls noch nicht)
    if (!isDocVisible) {
        const docStage = document.getElementById('ev-doc-stage');
        if (docStage) docStage.classList.add('ev-has-doc');

        const lineGroup = document.getElementById('ev-line-group');
        if (lineGroup) lineGroup.classList.add('ev-line-visible');

        isDocVisible = true;
    }

    currentFocusEl = el;
}

// ─────────────────────────────────────────────────────────────────
// Erklär-Box ausblenden + Linie entfernen
// ─────────────────────────────────────────────────────────────────

function hideElementDoc() {
    const docStage  = document.getElementById('ev-doc-stage');
    const lineGroup = document.getElementById('ev-line-group');

    if (docStage)  docStage.classList.remove('ev-has-doc');
    if (lineGroup) lineGroup.classList.remove('ev-line-visible');

    // Highlight vom zuletzt fokussierten Element entfernen
    if (currentFocusEl) {
        currentFocusEl.classList.remove('ev-element-focused');
        currentFocusEl.style.removeProperty('--ev-accent');
        currentFocusEl = null;
    }

    isDocVisible = false;
}

// ─────────────────────────────────────────────────────────────────
// Highlight-Rahmen auf dem gehöverten Element
// ─────────────────────────────────────────────────────────────────

function applyElementHighlight(el, computedColor, colorVar) {
    // Altes Highlight entfernen
    if (currentFocusEl && currentFocusEl !== el) {
        currentFocusEl.classList.remove('ev-element-focused');
        currentFocusEl.style.removeProperty('--ev-accent');
    }

    // CSS-Variable für die outline-color setzen (wird von .ev-element-focused genutzt)
    el.style.setProperty('--ev-accent', computedColor);
    el.classList.add('ev-element-focused');
}

// ─────────────────────────────────────────────────────────────────
// Doc-Box-Inhalt aktualisieren
// ─────────────────────────────────────────────────────────────────

function updateDocBoxContent(def, key, campaign, statusClass, colorVar, bgVar, computedColor) {
    const header      = document.getElementById('ev-doc-header');
    const iconUse     = document.getElementById('ev-doc-icon-use');
    const labelEl     = document.getElementById('ev-doc-label');
    const descEl      = document.getElementById('ev-doc-description');
    const docBox      = document.getElementById('ev-doc-box');

    if (!header || !iconUse || !labelEl || !descEl || !docBox) return;

    // Farbe auf Box-Rahmen anwenden
    docBox.style.borderColor = computedColor;

    // Header: Farbe, Hintergrund
    header.style.color           = computedColor;
    header.style.background      = bgVar;
    header.style.borderBottomColor = computedColor + '40';  // 25% Opacity-Hex

    // Icon + Label
    iconUse.setAttribute('href', `#icon-${def.icon}`);
    labelEl.textContent = def.label;

    // Beschreibungstext
    const rawDesc = typeof def.description === 'function'
        ? def.description(campaign, statusClass)
        : def.description;

    descEl.innerHTML = rawDesc.replace(/\n/g, '<br>');
}

// ─────────────────────────────────────────────────────────────────
// SVG L-förmige Verbindungslinie zeichnen
// ─────────────────────────────────────────────────────────────────

function drawLine(sourceEl, color) {
    const svg      = document.getElementById('ev-lines-svg');
    const evBody   = document.getElementById('ev-body');
    const docBox   = document.getElementById('ev-doc-box');
    const lineGroup = document.getElementById('ev-line-group');
    const linePath = document.getElementById('ev-line-path');
    const dotSrc   = document.getElementById('ev-dot-src');
    const dotDst   = document.getElementById('ev-dot-dst');

    if (!svg || !evBody || !docBox || !linePath || !dotSrc || !dotDst) return;

    const bodyRect   = evBody.getBoundingClientRect();
    const srcRect    = sourceEl.getBoundingClientRect();
    const dstRect    = docBox.getBoundingClientRect();
    const gapEl      = document.getElementById('ev-gap');

    // Mittelpunkt der Lücke (Knickpunkt der L-Linie)
    let midX = (bodyRect.left + bodyRect.right) / 2 - bodyRect.left; // Fallback: Mitte der Box
    if (gapEl) {
        const gapRect = gapEl.getBoundingClientRect();
        midX = (gapRect.left + gapRect.right) / 2 - bodyRect.left;
    }

    // Quellpunkt: rechter Rand des Elements, vertikal zentriert
    const x1 = srcRect.right  - bodyRect.left;
    const y1 = (srcRect.top + srcRect.bottom) / 2 - bodyRect.top;

    // Zielpunkt: linker Rand der Doc-Box, vertikal zentriert
    const x2 = dstRect.left   - bodyRect.left;
    const y2 = (dstRect.top + dstRect.bottom) / 2 - bodyRect.top;

    // L-förmiger Pfad: rechts → Knick → runter/rauf → links zur Box
    const d = [
        `M ${x1.toFixed(1)} ${y1.toFixed(1)}`,
        `L ${midX.toFixed(1)} ${y1.toFixed(1)}`,
        `L ${midX.toFixed(1)} ${y2.toFixed(1)}`,
        `L ${x2.toFixed(1)} ${y2.toFixed(1)}`,
    ].join(' ');

    linePath.setAttribute('d', d);
    linePath.setAttribute('stroke', color);

    dotSrc.setAttribute('cx', x1.toFixed(1));
    dotSrc.setAttribute('cy', y1.toFixed(1));
    dotSrc.setAttribute('fill', color);

    dotDst.setAttribute('cx', x2.toFixed(1));
    dotDst.setAttribute('cy', y2.toFixed(1));
    dotDst.setAttribute('fill', color);
}

// ─────────────────────────────────────────────────────────────────
// CSS-Variable zu berechnetem RGB-Wert auflösen
// ─────────────────────────────────────────────────────────────────

function resolveColor(cssVar) {
    const tmp = document.createElement('span');
    tmp.style.cssText = `color:${cssVar};position:absolute;visibility:hidden;pointer-events:none;`;
    document.body.appendChild(tmp);
    const color = getComputedStyle(tmp).color;
    document.body.removeChild(tmp);
    return color || '#64748b';
}
