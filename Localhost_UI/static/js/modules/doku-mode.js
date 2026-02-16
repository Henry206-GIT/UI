/**
 * ============================================================
 * Doku-Mode: Global Dashboard Documentation Inspector
 * ============================================================
 *
 * Provides an inspector-style documentation overlay for the entire dashboard.
 * When activated:
 * - All UI interactions are frozen (preventDefault on clicks)
 * - Hovering over any documented element shows a popup BELOW it
 * - A short vertical line connects the element to the popup
 * - Popup border/header color matches the element's accent color
 *
 * Coverage: Header, Stats Cards, Search, Campaign Boxes, Footer
 */

// ===========================================
// Module State
// ===========================================

let isActive = false;
let currentElement = null;
let hideTimer = null;
let popup = null;
let connector = null;
let hintOverlay = null;

const HIDE_DELAY = 80; // ms debounce before hiding popup


// ===========================================
// Comprehensive Element Documentation Map
// ===========================================

const ELEMENT_MAP = {
  // ─────────────────────────────────────────
  // HEADER CONTROLS
  // ─────────────────────────────────────────
  '#gridDebugBtn': {
    label: 'Grid Debug',
    icon: 'grid',
    colorVar: '--color-neutral',
    description: `Schaltet ein visuelles Raster ein, das die Spaltenstruktur des Dashboards zeigt.

Nützlich für Layout-Debugging und zur Überprüfung der Responsive-Breakpoints.`
  },

  '#glowToggleBtn': {
    label: 'Glow-Effekt',
    icon: 'activity',
    colorVar: '--color-neutral',
    description: `Öffnet die Glow-Einstellungen, um die Leuchteffekte um Kampagnen-Boxen anzupassen.

Verschiedene Intensitätsstufen: Subtil, Normal, Intensiv, oder komplett ausgeschaltet.`
  },

  '#farbenBtn': {
    label: 'Farb-Schema',
    icon: 'palette',
    colorVar: '--color-neutral',
    description: `Öffnet die Farbauswahl für das Dashboard-Theme.

Bietet verschiedene vordefinierte Farbschemas und die Möglichkeit, eigene Farben zu definieren.`
  },

  '.settings-button': {
    label: 'Einstellungen',
    icon: 'settings',
    colorVar: '--color-neutral',
    description: `Öffnet das zentrale Einstellungsmenü mit erweiterten Konfigurationsoptionen.

Hier können globale Dashboard-Parameter, Benachrichtigungen und weitere Funktionen angepasst werden.`
  },

  '.doku-mode-toggle': {
    label: 'Doku-Modus',
    icon: 'alert',
    colorVar: '--color-primary',
    description: `Aktiviert/deaktiviert den globalen Dokumentationsmodus.

<strong>Wenn aktiv:</strong> Alle Klick-Aktionen sind blockiert. Fahren Sie mit der Maus über UI-Elemente, um deren Dokumentation anzuzeigen.`
  },

  // ─────────────────────────────────────────
  // STATS DASHBOARD
  // ─────────────────────────────────────────
  '#activeCampaigns': {
    label: 'Aktive Kampagnen',
    icon: 'check-circle',
    colorVar: '--color-success',
    description: `Zeigt die Anzahl aller derzeit aktiven Kampagnen.

Eine Kampagne gilt als <strong>aktiv</strong>, wenn sie gerade E-Mails versendet oder auf den nächsten Versand wartet.`
  },

  '#manualPausedCampaigns': {
    label: 'Manuell pausiert',
    icon: 'pause-circle',
    colorVar: '--color-warning',
    description: `Anzahl der Kampagnen, die durch einen <strong>manuellen Benutzereingriff pausiert</strong> wurden.

Diese Kampagnen können über den "Fortsetzen"-Button wieder aktiviert werden.`
  },

  '#autoPausedCampaigns': {
    label: 'Auto-pausiert',
    icon: 'alert',
    colorVar: '--color-danger',
    description: `Kampagnen, die <strong>automatisch pausiert</strong> wurden, z.B. wegen:

• Fehlendem API-Schlüssel
• Überschrittenen Rate-Limits
• Systemfehlern oder Validierungsfehlern

Diese müssen ggf. manuell überprüft und behoben werden.`
  },

  '#totalCampaigns': {
    label: 'Gesamt-Kampagnen',
    icon: 'inbox',
    colorVar: '--color-neutral',
    description: `Die Gesamtzahl aller Kampagnen im System – unabhängig vom Status.

Summe aus aktiven, pausierten und abgeschlossenen Kampagnen.`
  },

  '#totalSent': {
    label: 'Gesendete E-Mails',
    icon: 'send',
    colorVar: '--color-neutral',
    description: `Die Gesamtanzahl aller bereits versendeten E-Mails über alle Kampagnen hinweg.

Beinhaltet erfolgreich zugestellte Nachrichten.`
  },

  '#totalRemaining': {
    label: 'Verbleibende E-Mails',
    icon: 'hourglass',
    colorVar: '--color-neutral',
    description: `Anzahl der E-Mails, die noch <strong>nicht versendet</strong> wurden.

Dies umfasst wartende E-Mails in aktiven und pausierten Kampagnen.`
  },

  // ─────────────────────────────────────────
  // SEARCH & FILTER
  // ─────────────────────────────────────────
  '[data-doku-element="campaign-search"]': {
    label: 'Kampagnen-Suche',
    icon: 'mail',
    colorVar: '--color-neutral',
    description: `Durchsucht alle Kampagnen in Echtzeit:

Tippen Sie einen <strong>Kampagnennamen</strong> oder eine <strong>Nummer</strong>, um die Liste zu filtern.
Die Ergebnisse werden sofort angezeigt, während Sie tippen.

<strong>Enter:</strong> Bestätigt die Suche und entfernt den Fokus.`
  },

  '[data-doku-element="search-clear-btn"]': {
    label: 'Suche löschen',
    icon: 'x-circle',
    colorVar: '--color-neutral',
    description: `Löscht den Suchbegriff und zeigt wieder alle Kampagnen an.

Erscheint nur, wenn ein Suchbegriff eingegeben wurde.`
  },

  '.tab-button': {
    label: 'Status-Filter',
    icon: 'activity',
    colorVar: '--color-neutral',
    description: `Filtert die Kampagnen-Liste nach Status:

<strong>Alle:</strong> Zeigt alle Kampagnen
<strong>Aktiv:</strong> Nur laufende Kampagnen
<strong>Pausiert:</strong> Manuell oder automatisch pausierte Kampagnen`
  },

  // ─────────────────────────────────────────
  // CAMPAIGN CARDS (using data-doku-element)
  // ─────────────────────────────────────────
  '[data-doku-element="status-icon"]': {
    label: 'Status-Icon',
    icon: 'activity',
    colorKey: 'status',
    description: (campaign, statusClass) => {
      const icons = {
        active: 'Grünes Häkchen – Kampagne läuft aktiv',
        'paused-manual': 'Gelbes Pause-Icon – Manuell pausiert',
        'paused-auto': 'Rotes Warn-Icon – Automatisch pausiert'
      };
      return icons[statusClass] || 'Status-Indikator für die Kampagne.';
    }
  },

  '[data-doku-element="campaign-name"]': {
    label: 'Kampagnenname',
    icon: 'file',
    colorKey: 'primary',
    description: (campaign) => `<strong>${escapeHtml(campaign.name)}</strong>

Der Name dieser Kampagne. Klicken Sie auf den Namen oder das Chevron-Icon, um die Details ein-/auszuklappen.`
  },

  '[data-doku-element="status-badge"]': {
    label: 'Status-Badge',
    icon: 'alert',
    colorKey: 'status',
    description: (campaign, statusClass) => {
      const badges = {
        active: '<strong>AKTIV:</strong> Kampagne versendet E-Mails planmäßig.',
        'paused-manual': '<strong>PAUSIERT:</strong> Manuell durch Benutzer angehalten.',
        'paused-auto': '<strong>AUTO-PAUSIERT:</strong> System hat Kampagne automatisch gestoppt.'
      };
      return badges[statusClass] || 'Status-Badge der Kampagne.';
    }
  },

  '[data-doku-element="chevron"]': {
    label: 'Details aufklappen',
    icon: 'arrow-right',
    colorKey: 'neutral',
    description: () => `Klappt die erweiterten Kampagnen-Details auf/zu.

Zeigt Fortschritt, Timer, CSV-Datei und weitere Informationen.`
  },

  '[data-doku-element="csv-file"]': {
    label: 'CSV-Datei',
    icon: 'file',
    colorKey: 'neutral',
    description: (campaign) => `Die verwendete CSV-Datei mit den Empfängerdaten:

<code>${escapeHtml(campaign.csv_file)}</code>

Enthält die E-Mail-Adressen und Variablen für die Personalisierung.`
  },

  '[data-doku-element="primary-action"]': {
    label: 'Haupt-Aktion',
    icon: 'send',
    colorKey: 'status',
    description: (campaign, statusClass) => {
      const actions = {
        active: '<strong>Pausieren:</strong> Hält die Kampagne an. E-Mails werden nicht mehr versendet.',
        'paused-manual': '<strong>Fortsetzen:</strong> Startet die pausierte Kampagne wieder.',
        'paused-auto': '<strong>Fortsetzen:</strong> Versucht, die Kampagne neu zu starten. Beheben Sie ggf. erst den Fehler.'
      };
      return actions[statusClass] || 'Primäre Steuerungsaktion für diese Kampagne.';
    }
  },

  '[data-doku-element="dashboard-button"]': {
    label: 'Brevo Dashboard',
    icon: 'arrow-up-right-from-square',
    colorKey: 'neutral',
    description: () => `Öffnet das externe Brevo-Dashboard in einem neuen Tab.

Dort können Sie detaillierte Statistiken, Bounce-Rates und weitere Metriken einsehen.`
  },

  '[data-doku-element="timer"]': {
    label: 'Countdown-Timer',
    icon: 'hourglass',
    colorKey: 'status',
    description: (campaign, statusClass) => {
      if (statusClass === 'active') {
        return `<strong>Nächste E-Mail in:</strong> Zeigt die verbleibende Zeit bis zum nächsten geplanten Versand.

Basiert auf dem konfigurierten Versand-Intervall (z.B. alle 2 Minuten).`;
      }
      return 'Timer ist pausiert. Wird bei Fortsetzen reaktiviert.';
    }
  },

  '[data-doku-element="progress"]': {
    label: 'Fortschrittsbalken',
    icon: 'chart',
    colorKey: 'status',
    description: (campaign) => {
      const sent = campaign.sent_count || 0;
      const total = campaign.total_emails || 1;
      const percent = Math.round((sent / total) * 100);
      return `<strong>${sent} von ${total} E-Mails</strong> versendet (${percent}%).

Der Fortschrittsbalken visualisiert, wie viele E-Mails bereits verschickt wurden.`;
    }
  },

  '[data-doku-element="details"]': {
    label: 'Kampagnen-Details',
    icon: 'mail',
    colorKey: 'neutral',
    description: (campaign) => `Zeigt erweiterte Informationen:

• <strong>Betreff:</strong> ${escapeHtml(campaign.subject || '–')}
• <strong>Absender:</strong> ${escapeHtml(campaign.sender_name || '–')} &lt;${escapeHtml(campaign.sender_email || '–')}&gt;
• <strong>Gestartet:</strong> ${escapeHtml(campaign.start_time ? new Date(campaign.start_time).toLocaleString('de-DE') : '–')}`
  },

  '[data-doku-element="pause-reason"]': {
    label: 'Pause-Grund',
    icon: 'file',
    colorKey: 'status',
    description: () => `Erklärt, <strong>warum</strong> die Kampagne pausiert wurde.

Wird nur bei <strong>Auto-Pause</strong> angezeigt (z.B. "API-Schlüssel fehlt", "Rate-Limit überschritten").`
  },

  '[data-doku-element="paused-by"]': {
    label: 'Pausiert von',
    icon: 'alert',
    colorKey: 'status',
    description: (campaign) => {
      const pausedBy = campaign.paused_by || 'System';
      return `Wurde pausiert durch: <strong>${escapeHtml(pausedBy)}</strong>

Bei manueller Pause wird der Benutzername angezeigt, bei Auto-Pause "System".`;
    }
  },

  '.doku-button': {
    label: 'UI-Dokumentation',
    icon: 'alert',
    colorKey: 'primary',
    description: () => `Öffnet die <strong>Exploded View</strong> dieser Kampagnen-Box.

Zeigt eine detaillierte Hover-Dokumentation aller UI-Elemente mit verbindenden Linien und Erklärungen.`
  },

  // ─────────────────────────────────────────
  // SETTINGS MODAL
  // ─────────────────────────────────────────
  '[data-doku-element="scheduler-status"]': {
    label: 'Scheduler-Status',
    icon: 'activity',
    colorVar: '--color-neutral',
    description: () => `Zeigt den <strong>aktuellen Status</strong> des Schedulers.

<strong>Läuft:</strong> Automatischer E-Mail-Versand und Response-Checks sind aktiv.
<strong>Gestoppt:</strong> Alle automatischen Prozesse sind pausiert.`
  },

  '[data-doku-element="scheduler-start"]': {
    label: 'Scheduler starten',
    icon: 'play',
    colorVar: '--color-success',
    description: () => `Startet den <strong>Scheduler</strong> und aktiviert alle automatischen Prozesse:

• <strong>E-Mail-Versand:</strong> Versendet E-Mails nach konfigurierten Intervallen
• <strong>Response-Check:</strong> Überprüft Postfach auf Antworten
• <strong>Auto-Pause:</strong> Pausiert Kampagnen bei erkannten Antworten`
  },

  '[data-doku-element="scheduler-stop"]': {
    label: 'Scheduler stoppen',
    icon: 'pause-circle',
    colorVar: '--color-danger',
    description: () => `Stoppt den <strong>Scheduler</strong> und pausiert alle automatischen Prozesse.

Aktive Kampagnen bleiben aktiv, aber es werden keine E-Mails versendet und keine Response-Checks durchgeführt, bis der Scheduler wieder gestartet wird.`
  },

  '[data-doku-element="manual-response-check"]': {
    label: 'Manueller Response-Check',
    icon: 'mail',
    colorVar: '--color-primary',
    description: () => `Führt sofort einen <strong>Response-Check</strong> durch:

1. Verbindet mit IMAP-Postfach
2. Sucht nach neuen E-Mails
3. Prüft, ob Antworten zu aktiven Kampagnen vorliegen
4. Pausiert betroffene Kampagnen automatisch

Nützlich, um manuell zu prüfen, ohne auf das nächste automatische Intervall zu warten.`
  },

  '[data-doku-element="manual-email-send"]': {
    label: 'Manueller E-Mail-Versand',
    icon: 'send',
    colorVar: '--color-primary',
    description: () => `Löst <strong>sofort einen E-Mail-Versand</strong> aus:

1. Prüft alle aktiven Kampagnen
2. Versendet fällige E-Mails (basierend auf Wartezeit)
3. Aktualisiert Kampagnen-Status und Zähler

Überschreibt das konfigurierte Versand-Intervall für einen einmaligen sofortigen Durchlauf.`
  },

  '[data-doku-element="wait-time-inputs"]': {
    label: 'Wartezeit zwischen E-Mails',
    icon: 'hourglass',
    colorVar: '--color-neutral',
    description: () => `Konfiguriert die <strong>Mindest-Wartezeit</strong> zwischen zwei E-Mails <strong>derselben Kampagne</strong>:

• <strong>Standard:</strong> 3 Tage
• <strong>Format:</strong> Tage / Stunden / Minuten / Sekunden

Beispiel: "3 Tage 0 Std 0 Min 0 Sek" bedeutet, dass nach dem Versand einer E-Mail mindestens 3 Tage vergehen müssen, bevor die nächste E-Mail dieser Kampagne versendet wird.`
  },

  '[data-doku-element="check-interval"]': {
    label: 'Response-Check Intervall',
    icon: 'clock',
    colorVar: '--color-neutral',
    description: () => `Legt fest, <strong>wie oft</strong> das E-Mail-Postfach auf Antworten überprüft wird:

• <strong>Standard:</strong> 5 Minuten
• <strong>Einheit:</strong> Minuten

Je kürzer das Intervall, desto schneller werden Antworten erkannt und Kampagnen pausiert. Bei sehr vielen Kampagnen kann ein kürzeres Intervall die IMAP-Server-Belastung erhöhen.`
  },

  '[data-doku-element="send-interval"]': {
    label: 'E-Mail-Versand Intervall',
    icon: 'clock',
    colorVar: '--color-neutral',
    description: () => `Legt fest, <strong>wie oft</strong> der automatische E-Mail-Versand-Prozess läuft:

• <strong>Standard:</strong> 60 Minuten
• <strong>Einheit:</strong> Minuten

Bei jedem Durchlauf werden alle aktiven Kampagnen geprüft und fällige E-Mails versendet. Ein kürzeres Intervall bedeutet häufigere Versand-Checks, aber auch mehr API-Calls.`
  },

  '[data-doku-element="config-save"]': {
    label: 'Konfiguration speichern',
    icon: 'check',
    colorVar: '--color-success',
    description: () => `Speichert alle Timer-Konfigurationen:

• Wartezeit zwischen E-Mails
• Response-Check Intervall
• E-Mail-Versand Intervall

<strong>Wichtig:</strong> Bei Änderung der Intervalle wird der Scheduler automatisch neu gestartet, um die neuen Einstellungen zu übernehmen.`
  },

  '[data-doku-element="csv-file-input"]': {
    label: 'CSV-Datei Pfad',
    icon: 'file',
    colorVar: '--color-neutral',
    description: () => `Pfad zur <strong>CSV-Datei</strong> mit E-Mail-Adressen für die neue Kampagne:

• <strong>Format:</strong> Relativer oder absoluter Pfad
• <strong>Beispiel:</strong> <code>email_campaign_5.csv</code>

Die CSV-Datei muss folgende Spalten enthalten:
• <code>email</code> - E-Mail-Adresse des Empfängers
• Optional: Weitere Spalten für Personalisierungsvariablen`
  },

  '[data-doku-element="add-campaign-btn"]': {
    label: 'Kampagne hinzufügen',
    icon: 'mail',
    colorVar: '--color-primary',
    description: () => `Erstellt eine <strong>neue Kampagne</strong> aus der angegebenen CSV-Datei:

1. Lädt Empfänger aus der CSV
2. Erstellt Kampagne mit Status "Nicht gestartet"
3. Fügt Kampagne zur Liste hinzu

Die neue Kampagne muss manuell über den "Starten"-Button aktiviert werden.`
  }
};

// Color resolution maps (match exploded-view.js)
const STATUS_COLOR_VAR = {
  active: '--color-success',
  'paused-manual': '--color-warning',
  'paused-auto': '--color-danger'
};

const COLOR_KEY_MAP = {
  status: null, // resolved dynamically
  primary: '--color-primary',
  neutral: '--color-neutral'
};


// ===========================================
// Public API
// ===========================================

/**
 * Toggle the global documentation mode on/off
 */
export function toggleDokuMode() {
  isActive = !isActive;
  const body = document.body;
  const toggleBtn = document.querySelector('.doku-mode-toggle');

  if (isActive) {
    body.classList.add('doku-mode-active');
    toggleBtn?.classList.add('active');
    initDokuMode();
  } else {
    body.classList.remove('doku-mode-active');
    toggleBtn?.classList.remove('active');
    cleanupDokuMode();
  }
}


// ===========================================
// Initialization & Cleanup
// ===========================================

function initDokuMode() {
  // Create DOM elements
  createPopup();
  createConnector();
  createHintOverlay();

  // Attach global listeners
  document.addEventListener('click', blockClicks, true); // capture phase
  document.addEventListener('mouseover', handleMouseOver);
  document.addEventListener('mouseout', handleMouseOut);

  console.log('[Doku-Mode] Activated – UI frozen, hover over elements for documentation');
}

function cleanupDokuMode() {
  // Remove event listeners
  document.removeEventListener('click', blockClicks, true);
  document.removeEventListener('mouseover', handleMouseOver);
  document.removeEventListener('mouseout', handleMouseOut);

  // Remove DOM elements
  popup?.remove();
  connector?.remove();
  hintOverlay?.remove();

  // Reset state
  popup = null;
  connector = null;
  hintOverlay = null;
  currentElement = null;
  cancelHideTimer();

  console.log('[Doku-Mode] Deactivated');
}


// ===========================================
// Event Handlers
// ===========================================

/**
 * Block all clicks in capture phase when doku mode is active
 */
function blockClicks(e) {
  if (!isActive) return;

  // Allow clicks on the doku-mode toggle itself
  if (e.target.closest('.doku-mode-toggle')) {
    return;
  }

  e.preventDefault();
  e.stopPropagation();
}

/**
 * Handle mouseover on documented elements
 */
function handleMouseOver(e) {
  if (!isActive) return;

  const target = e.target;
  const docInfo = findDocumentation(target);

  if (!docInfo) {
    // Not a documented element – schedule hide if popup is visible
    if (currentElement && !target.closest('.doku-popup')) {
      scheduleHide();
    }
    return;
  }

  const { element, def, campaign, statusClass } = docInfo;

  // Same element? Do nothing
  if (currentElement === element) {
    cancelHideTimer();
    return;
  }

  // New element - immediately clean up old element first
  cancelHideTimer();

  // Force cleanup of previous element before showing new one
  if (currentElement && currentElement !== element) {
    currentElement.classList.remove('doku-inspectable', 'doku-hovered');
    currentElement.style.removeProperty('--doku-accent');
  }

  showDocumentation(element, def, campaign, statusClass);
}

/**
 * Handle mouseout – schedule hide with debounce
 */
function handleMouseOut(e) {
  if (!isActive || !currentElement) return;

  const relatedTarget = e.relatedTarget;

  // If moving into the popup itself, cancel hide
  if (relatedTarget && relatedTarget.closest('.doku-popup')) {
    return;
  }

  scheduleHide();
}


// ===========================================
// Documentation Lookup
// ===========================================

/**
 * Walk up the DOM tree to find a documented element
 * Returns { element, def, campaign?, statusClass? } or null
 */
function findDocumentation(target) {
  let el = target;
  let depth = 0;
  const MAX_DEPTH = 15;

  while (el && el !== document.body && depth < MAX_DEPTH) {
    // Try ID selector
    if (el.id) {
      const selector = `#${el.id}`;
      if (ELEMENT_MAP[selector]) {
        return { element: el, def: ELEMENT_MAP[selector] };
      }
    }

    // Try class selector
    for (const cls of el.classList || []) {
      const selector = `.${cls}`;
      if (ELEMENT_MAP[selector]) {
        return { element: el, def: ELEMENT_MAP[selector] };
      }
    }

    // Try data-doku-element (campaign cards)
    const dokuKey = el.getAttribute('data-doku-element');
    if (dokuKey) {
      const selector = `[data-doku-element="${dokuKey}"]`;
      if (ELEMENT_MAP[selector]) {
        // Need to find the campaign data
        const campaignCard = el.closest('.campaign-card');
        const campaign = campaignCard ? extractCampaignData(campaignCard) : null;
        const statusClass = campaignCard?.classList.contains('active') ? 'active' :
                            campaignCard?.classList.contains('paused-manual') ? 'paused-manual' :
                            campaignCard?.classList.contains('paused-auto') ? 'paused-auto' : null;

        return { element: el, def: ELEMENT_MAP[selector], campaign, statusClass };
      }
    }

    // Try data-doku (inline documentation)
    const dokuContent = el.getAttribute('data-doku');
    if (dokuContent) {
      // Extract label from the content (first <strong> tag)
      const labelMatch = dokuContent.match(/<strong>(.*?)<\/strong>/);
      const label = labelMatch ? labelMatch[1] : 'Element';

      // Use icon from parent or default
      const icon = 'alert';

      // Create inline definition
      const inlineDef = {
        label: label,
        icon: icon,
        colorVar: el.style.getPropertyValue('--doku-accent') || '--color-primary',
        description: dokuContent
      };

      return { element: el, def: inlineDef };
    }

    el = el.parentElement;
    depth++;
  }

  return null;
}

/**
 * Extract campaign data from a campaign card's DOM
 */
function extractCampaignData(card) {
  const nameEl = card.querySelector('[data-doku-element="campaign-name"]');
  const csvEl = card.querySelector('[data-doku-element="csv-file"]');
  const progressEl = card.querySelector('.progress-text');
  const detailsEl = card.querySelector('[data-doku-element="details"]');

  const campaign = {
    name: nameEl?.textContent?.trim() || 'Unbekannte Kampagne',
    csv_file: csvEl?.textContent?.trim() || '–',
    sent_count: 0,
    total_emails: 0
  };

  // Parse progress: "X von Y versendet"
  if (progressEl) {
    const match = progressEl.textContent.match(/(\d+)\s+von\s+(\d+)/);
    if (match) {
      campaign.sent_count = parseInt(match[1], 10);
      campaign.total_emails = parseInt(match[2], 10);
    }
  }

  // Extract details if expanded
  if (detailsEl) {
    const subjectEl = detailsEl.querySelector('.detail-item:nth-child(1) .detail-value');
    const senderNameEl = detailsEl.querySelector('.detail-item:nth-child(2) .detail-value');
    const senderEmailEl = detailsEl.querySelector('.detail-item:nth-child(3) .detail-value');
    const startTimeEl = detailsEl.querySelector('.detail-item:nth-child(4) .detail-value');

    campaign.subject = subjectEl?.textContent?.trim();
    campaign.sender_name = senderNameEl?.textContent?.trim();
    campaign.sender_email = senderEmailEl?.textContent?.trim();
    campaign.start_time = startTimeEl?.textContent?.trim();
  }

  const pauseReasonEl = card.querySelector('[data-doku-element="pause-reason"]');
  const pausedByEl = card.querySelector('[data-doku-element="paused-by"] .detail-value');

  campaign.pause_reason = pauseReasonEl?.textContent?.trim();
  campaign.paused_by = pausedByEl?.textContent?.trim();

  return campaign;
}


// ===========================================
// Show/Hide Documentation
// ===========================================

function showDocumentation(element, def, campaign, statusClass) {
  // Remove highlight from previous element if it exists
  if (currentElement && currentElement !== element) {
    currentElement.classList.remove('doku-inspectable', 'doku-hovered');
    currentElement.style.removeProperty('--doku-accent');
  }

  currentElement = element;

  // Hide hint overlay
  if (hintOverlay) {
    hintOverlay.classList.add('hidden');
  }

  // Resolve color
  let colorVar = def.colorVar;
  if (def.colorKey) {
    colorVar = COLOR_KEY_MAP[def.colorKey];
    if (def.colorKey === 'status' && statusClass) {
      colorVar = STATUS_COLOR_VAR[statusClass];
    }
  }
  const computedColor = resolveColor(colorVar || '--color-primary');

  // Set CSS variable for theming
  document.documentElement.style.setProperty('--doku-accent', computedColor);

  // Apply colors directly to popup elements as inline styles
  applyPopupColors(computedColor, element);

  // Update popup content
  updatePopupContent(def, campaign, statusClass);

  // Add highlight to element FIRST
  element.classList.add('doku-inspectable', 'doku-hovered');
  element.style.setProperty('--doku-accent', computedColor);

  // Remove visible class temporarily to ensure fresh state
  popup.classList.remove('visible');
  connector.classList.remove('visible');

  // Use requestAnimationFrame to ensure DOM has been laid out before measuring
  requestAnimationFrame(() => {
    // Position popup below element
    positionPopup(element);

    // Wait one more frame to ensure popup is fully positioned
    requestAnimationFrame(() => {
      // Draw connector line AFTER popup is positioned
      drawConnector(element, computedColor);

      // Now show everything with transition
      popup.classList.add('visible');
      connector.classList.add('visible');
    });
  });
}

function hideDocumentation() {
  if (currentElement) {
    currentElement.classList.remove('doku-inspectable', 'doku-hovered');
    currentElement.style.removeProperty('--doku-accent');
    currentElement = null;
  }

  popup?.classList.remove('visible');
  connector?.classList.remove('visible');

  // Show hint overlay again
  if (hintOverlay) {
    hintOverlay.classList.remove('hidden');
  }
}

function scheduleHide() {
  cancelHideTimer();
  hideTimer = setTimeout(() => {
    hideDocumentation();
  }, HIDE_DELAY);
}

function cancelHideTimer() {
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}


// ===========================================
// Popup Rendering & Positioning
// ===========================================

/**
 * Apply color theming to popup elements based on the hovered element's actual colors
 */
function applyPopupColors(accentColor, element) {
  if (!popup || !element) return;

  // Get the actual background color of the hovered element
  // Walk up the DOM tree until we find a non-transparent background
  const elementBgColor = getActualBackgroundColor(element);

  // Apply colors directly - use element's background for popup
  popup.style.borderColor = accentColor;
  popup.style.backgroundColor = elementBgColor;

  const header = popup.querySelector('.doku-popup-header');
  if (header) {
    header.style.backgroundColor = elementBgColor;
    header.style.borderBottomColor = accentColor;
  }

  const body = popup.querySelector('.doku-popup-body');
  if (body) {
    body.style.backgroundColor = elementBgColor;
  }

  const icon = popup.querySelector('.doku-popup-icon');
  if (icon) {
    icon.style.color = accentColor;
  }
}

/**
 * Get the actual visible background color of an element
 * Walks up the DOM tree until a non-transparent background is found
 */
function getActualBackgroundColor(element) {
  let el = element;
  let depth = 0;
  const MAX_DEPTH = 20;

  while (el && el !== document.body && depth < MAX_DEPTH) {
    const bgColor = getComputedStyle(el).backgroundColor;

    // Check if background is not transparent
    if (bgColor && bgColor !== 'transparent' && bgColor !== 'rgba(0, 0, 0, 0)') {
      // Check if it's actually visible (not fully transparent)
      const alphaMatch = bgColor.match(/rgba?\([^,]+,[^,]+,[^,]+,?\s*([\d.]+)?\)/);
      if (!alphaMatch || parseFloat(alphaMatch[1] || '1') > 0) {
        return bgColor;
      }
    }

    el = el.parentElement;
    depth++;
  }

  // Fallback: use --bg-elevated from CSS variables
  const fallbackColor = getComputedStyle(document.documentElement).getPropertyValue('--bg-elevated').trim();
  return fallbackColor || '#ffffff';
}

function createPopup() {
  popup = document.createElement('div');
  popup.className = 'doku-popup';
  popup.innerHTML = `
    <div class="doku-popup-header">
      <svg class="doku-popup-icon icon">
        <use href="#icon-alert"></use>
      </svg>
      <h4 class="doku-popup-title">Element</h4>
    </div>
    <div class="doku-popup-body">
      <p>Dokumentation wird geladen…</p>
    </div>
  `;

  // Prevent mouseout when hovering popup itself
  popup.addEventListener('mouseenter', cancelHideTimer);
  popup.addEventListener('mouseleave', scheduleHide);

  document.body.appendChild(popup);
}

function updatePopupContent(def, campaign, statusClass) {
  const iconEl = popup.querySelector('.doku-popup-icon use');
  const titleEl = popup.querySelector('.doku-popup-title');
  const bodyEl = popup.querySelector('.doku-popup-body');

  iconEl.setAttribute('href', `#icon-${def.icon}`);
  titleEl.textContent = def.label;

  let description = def.description;
  if (typeof description === 'function') {
    description = description(campaign, statusClass);
  }

  // Replace newlines with <br>, but don't double-escape HTML
  const html = description.replace(/\n/g, '<br>');
  bodyEl.innerHTML = `<p>${html}</p>`;
}

// Helper: Check if element is a header icon (top-left controls)
function isHeaderIcon(element) {
  const headerIconSelectors = [
    '#gridDebugBtn',
    '#glowToggleBtn',
    '#farbenBtn',
    '.settings-button',
    '.doku-mode-toggle'
  ];

  return headerIconSelectors.some(selector => {
    if (selector.startsWith('#')) {
      return element.id === selector.slice(1);
    } else if (selector.startsWith('.')) {
      return element.classList.contains(selector.slice(1));
    }
    return false;
  });
}

function positionPopup(element) {
  const rect = element.getBoundingClientRect();
  const popupRect = popup.getBoundingClientRect();

  const SPACING = 16; // gap between element and popup
  const VIEWPORT_PADDING = 16;

  // SPECIAL CASE: Header icons (top-left) → show popup to the RIGHT
  if (isHeaderIcon(element)) {
    const left = rect.right + SPACING;
    const top = rect.top + (rect.height / 2) - (popupRect.height / 2); // vertically centered

    // Clamp vertical position
    const clampedTop = Math.max(VIEWPORT_PADDING, Math.min(top, window.innerHeight - popupRect.height - VIEWPORT_PADDING));

    popup.style.top = `${clampedTop}px`;
    popup.style.left = `${left}px`;
    return;
  }

  // DEFAULT: Show popup BELOW element (centered)
  let top = rect.bottom + SPACING;
  let left = rect.left + (rect.width / 2) - (popupRect.width / 2); // center horizontally

  // Clamp horizontal position
  const maxLeft = window.innerWidth - popupRect.width - VIEWPORT_PADDING;
  left = Math.max(VIEWPORT_PADDING, Math.min(left, maxLeft));

  // Flip above if near bottom
  const spaceBelow = window.innerHeight - rect.bottom;
  const spaceAbove = rect.top;
  const popupHeight = popupRect.height;

  if (spaceBelow < popupHeight + SPACING + VIEWPORT_PADDING && spaceAbove > spaceBelow) {
    top = rect.top - popupHeight - SPACING;
  }

  // Clamp vertical position
  top = Math.max(VIEWPORT_PADDING, Math.min(top, window.innerHeight - popupHeight - VIEWPORT_PADDING));

  popup.style.top = `${top}px`;
  popup.style.left = `${left}px`;
}


// ===========================================
// Connector Line (SVG)
// ===========================================

function createConnector() {
  connector = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  connector.classList.add('doku-connector');
  connector.setAttribute('width', '100%');
  connector.setAttribute('height', '100%');
  connector.style.cssText = 'position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; pointer-events: none;';

  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('id', 'doku-connector-line');
  connector.appendChild(line);

  const dot1 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot1.setAttribute('id', 'doku-connector-dot-start');
  dot1.setAttribute('r', '4');
  connector.appendChild(dot1);

  const dot2 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot2.setAttribute('id', 'doku-connector-dot-end');
  dot2.setAttribute('r', '4');
  connector.appendChild(dot2);

  document.body.appendChild(connector);
}

function drawConnector(element, color) {
  const line = connector.querySelector('#doku-connector-line');
  const dot1 = connector.querySelector('#doku-connector-dot-start');
  const dot2 = connector.querySelector('#doku-connector-dot-end');

  const elemRect = element.getBoundingClientRect();
  const popupRect = popup.getBoundingClientRect();

  let x1, y1, x2, y2;

  // SPECIAL CASE: Header icons → horizontal line from right side of icon to left side of popup
  if (isHeaderIcon(element)) {
    // Start: right-center of element
    x1 = elemRect.right;
    y1 = elemRect.top + elemRect.height / 2;

    // End: left-center of popup
    x2 = popupRect.left;
    y2 = popupRect.top + popupRect.height / 2;
  } else {
    // DEFAULT: vertical line from bottom-center of element to top/bottom-center of popup
    // Start: bottom-center of element
    x1 = elemRect.left + elemRect.width / 2;
    y1 = elemRect.bottom;

    // End: top-center of popup (or bottom-center if flipped above)
    x2 = popupRect.left + popupRect.width / 2;
    y2 = popupRect.top;

    // Check if popup is above element (flipped)
    if (popupRect.bottom < elemRect.top) {
      y2 = popupRect.bottom;
    }
  }

  // Draw line
  line.setAttribute('x1', x1);
  line.setAttribute('y1', y1);
  line.setAttribute('x2', x2);
  line.setAttribute('y2', y2);
  line.setAttribute('stroke', color);

  dot1.setAttribute('cx', x1);
  dot1.setAttribute('cy', y1);
  dot1.setAttribute('fill', color);

  dot2.setAttribute('cx', x2);
  dot2.setAttribute('cy', y2);
  dot2.setAttribute('fill', color);
}


// ===========================================
// Hint Overlay
// ===========================================

function createHintOverlay() {
  hintOverlay = document.createElement('div');
  hintOverlay.className = 'doku-hint-overlay';
  hintOverlay.innerHTML = `
    <svg class="icon">
      <use href="#icon-alert"></use>
    </svg>
    <span>Fahren Sie mit der Maus über ein UI-Element, um dessen Dokumentation zu sehen <span class="doku-hint-arrow">↓</span></span>
  `;
  document.body.appendChild(hintOverlay);
}


// ===========================================
// Utility: Resolve CSS Variable to RGB
// ===========================================

function resolveColor(cssVar) {
  if (!cssVar || !cssVar.startsWith('--')) {
    return cssVar; // already a color value
  }

  const temp = document.createElement('span');
  temp.style.color = `var(${cssVar})`;
  temp.style.display = 'none';
  document.body.appendChild(temp);

  const computed = window.getComputedStyle(temp).color;
  document.body.removeChild(temp);

  return computed;
}


// ===========================================
// Utility: HTML Escaping
// ===========================================

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
