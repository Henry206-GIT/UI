/**
 * Main Application Entry Point
 * Orchestrates all modules and initializes the Brevo Campaign Dashboard
 */

// Import all modules
import * as State from './modules/state.js';
import * as Stats from './modules/stats.js';
import * as API from './modules/api.js';
import * as Campaigns from './modules/campaigns.js';
import * as Search from './modules/search.js';
import * as Timers from './modules/timers.js';
import * as Controls from './modules/controls.js';
import * as Scheduler from './modules/scheduler.js';
import * as UI from './modules/ui.js';
import * as Theme from './modules/theme.js';
import * as Tooltips from './modules/tooltips.js';
import * as Config from './modules/config.js';
import * as BoundingBox from './tools/boundingBox.js';
import * as Glow from './modules/glow.js';
import * as ExplodedView from './modules/exploded-view.js';
import * as DokuMode from './modules/doku-mode.js';

// ============================================================
// Expose functions to window object for inline onclick handlers
// ============================================================

// Campaign Controls
window.toggleCampaign = Controls.toggleCampaign;
window.startCampaign = Controls.startCampaign;
window.toggleBlacklist = Controls.toggleBlacklist;
window.updatePauseReason = Controls.updatePauseReason;

// UI Functions
window.toggleCampaignCard = UI.toggleCampaignCard;
window.handleCardKeydown = UI.handleCardKeydown;

// Glow Functions
window.openGlowModal    = Glow.openGlowModal;
window.closeGlowModal   = Glow.closeGlowModal;
window.saveGlowConfig   = Glow.saveGlowConfig;
window.resetGlowConfig  = Glow.resetGlowConfig;
window.onGlobalToggle   = Glow.onGlobalToggle;
window.onStatusField    = Glow.onStatusField;
window.quickToggleGlow  = Glow.quickToggleGlow;

// Search Functions
window.handleSearch = Search.handleSearch;
window.clearSearch = Search.clearSearch;
window.handleSearchKeydown = Search.handleSearchKeydown;

// Config/Settings Functions
window.openSettings = Config.openSettings;
window.closeSettings = Config.closeSettings;
window.startScheduler = Config.startScheduler;
window.stopScheduler = Config.stopScheduler;
window.manualResponseCheck = Config.manualResponseCheck;
window.manualEmailSend = Config.manualEmailSend;
window.loadConfig = Config.loadConfig;
window.saveConfig = Config.saveConfig;
window.addCampaign = Config.addCampaign;

// Theme Functions
window.openFarbenModal = Theme.openFarbenModal;
window.closeFarbenModal = Theme.closeFarbenModal;
window.setThemeMode = Theme.setThemeMode;
window.selectPreset = Theme.selectPreset;
window.selectCustom = Theme.selectCustom;
window.updateColor = Theme.updateColor;
window.saveTheme = Theme.saveTheme;
window.resetTheme = Theme.resetTheme;
window.generateWorldFromColor = Theme.generateWorldFromColor;
window.resetCustomColors = Theme.resetCustomColors;
window.updateHSLFromSliders = Theme.updateHSLFromSliders;
window.selectColorForEditing = Theme.selectColorForEditing;

// Scheduler Functions
window.startSchedulerFromWarning = Scheduler.startSchedulerFromWarning;

// Exploded View (Dokumentations-Overlay)
window.openExplodedView  = ExplodedView.openExplodedView;
window.closeExplodedView = ExplodedView.closeExplodedView;

// Doku Mode (Global Documentation Inspector)
window.toggleDokuMode = DokuMode.toggleDokuMode;

// ============================================================
// Application Initialization
// ============================================================

/**
 * Initialize the dashboard application
 * Order matters: theme → DOM → tooltips → data loading → auto-refresh
 */
async function initializeApp() {
    // 1. Initialize theme system (must run before DOM ready for flash prevention)
    Theme.initTheme();

    // 2. Wait for DOM to be ready
    if (document.readyState === 'loading') {
        await new Promise(resolve => {
            document.addEventListener('DOMContentLoaded', resolve);
        });
    }

    // 3. Initialize tooltips
    Tooltips.initTooltips();

    // 3b. Initialize glow system (reads from server, applies CSS vars)
    await Glow.initGlow();

    // 4. Setup modal keyboard handlers
    Config.setupModalKeyHandlers();

    // 5. Load initial data
    try {
        await API.loadCampaigns();
        await Campaigns.updateCampaignsList();
        Stats.updateStats();
        Timers.startTimerUpdates();

        // Check scheduler warning after initial load
        Scheduler.checkSchedulerWarning();
    } catch (error) {
        console.error('Failed to load initial data:', error);
        UI.showError('Fehler beim Laden der Daten');
    }

    // 6. Start auto-refresh
    UI.startAutoRefresh();

    // 7. Setup search input focus tracking
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('focus', () => {
            window.isInputFocused = true;
        });
        searchInput.addEventListener('blur', () => {
            window.isInputFocused = false;
        });
    }

    // 8. Load scheduler status
    Config.loadSchedulerStatus();

    console.log('✓ Brevo Campaign Dashboard initialized');
}

// ============================================================
// Start Application
// ============================================================

// Expose state flags to window for backwards compatibility
window.isInputFocused = false;

// Initialize the application
initializeApp().catch(error => {
    console.error('Fatal error during initialization:', error);
    UI.showError('Kritischer Fehler beim Initialisieren der Anwendung');
});
