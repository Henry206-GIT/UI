/**
 * Glow Module
 *
 * Manages per-status glow effects on campaign cards:
 * - Configurable color, intensity, and blur per status
 * - Persists config to localStorage + Flask API
 * - Live preview while editing
 */

import { pauseAutoRefresh, resumeAutoRefresh } from './ui.js';

const GLOW_STORAGE_KEY = 'campaign-glow-config';

const DEFAULT_CONFIG = {
    enabled: true,
    active: {
        useThemeColor: true,
        color: '#14b8a6',
        intensity: 35,
        blur: 18,
    },
    paused_auto: {
        useThemeColor: true,
        color: '#dc2626',
        intensity: 35,
        blur: 18,
    },
    paused_manual: {
        useThemeColor: true,
        color: '#f59e0b',
        intensity: 28,
        blur: 16,
    },
    ui_cards: {
        useThemeColor: true,
        color: '#2563eb',
        intensity: 18,
        blur: 20,
    },
    header: {
        useThemeColor: true,
        color: '#2563eb',
        intensity: 15,
        blur: 28,
    },
};

let config = structuredClone(DEFAULT_CONFIG);

// ─── CSS Application ─────────────────────────────────────────────────────────

function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
    };
}

function buildGlowShadow(hexColor, intensity, blurBase) {
    const { r, g, b } = hexToRgb(hexColor);
    const t = intensity / 100; // 0..1

    // 5-layer exponential falloff — echte Lichtquellen-Physik:
    // Hotspot hell → Kern → Mitte → Außen → Edge fast = 0
    // Blur wächst exponentiell, Alpha fällt exponentiell → glatte Kurve bis 0
    const layers = [
        { mult: 0.07, alpha: 0.80 },  // Hotspot  – scharf, hell
        { mult: 0.22, alpha: 0.48 },  // Kern     – deutlich sichtbar
        { mult: 0.50, alpha: 0.22 },  // Mitte    – weich
        { mult: 1.00, alpha: 0.09 },  // Außen    – subtil
        { mult: 2.00, alpha: 0.02 },  // Edge     – fast 0, smooth fadeout
    ];

    return layers
        .map(({ mult, alpha }) => {
            const px = Math.max(1, Math.round(blurBase * mult));
            const a  = (t * alpha).toFixed(4);
            return `0 0 ${px}px rgba(${r},${g},${b},${a})`;
        })
        .join(', ');
}

function getThemeColor(varName) {
    return getComputedStyle(document.documentElement).getPropertyValue(varName).trim() || null;
}

export function applyGlowConfig() {
    const root = document.documentElement;
    if (!config.enabled) {
        ['--glow-success','--glow-danger','--glow-warning','--glow-ui','--glow-header']
            .forEach(v => root.style.setProperty(v, 'none'));
        document.body.classList.add('glow-disabled');
        return;
    }
    document.body.classList.remove('glow-disabled');

    const resolve = (status, themeVar) => {
        const s = config[status];
        const color = s.useThemeColor ? (getThemeColor(themeVar) || s.color) : s.color;
        return buildGlowShadow(color, s.intensity, s.blur);
    };

    root.style.setProperty('--glow-success', resolve('active',        '--color-success'));
    root.style.setProperty('--glow-danger',  resolve('paused_auto',   '--color-danger'));
    root.style.setProperty('--glow-warning', resolve('paused_manual', '--color-warning'));
    root.style.setProperty('--glow-ui',      resolve('ui_cards',      '--color-primary'));
    root.style.setProperty('--glow-header',  resolve('header',        '--color-primary'));
}

// ─── Persistence ──────────────────────────────────────────────────────────────

async function loadFromStorage() {
    // Try to load from API first (server-side persistence)
    try {
        const response = await fetch('/api/glow');
        if (response.ok) {
            const serverConfig = await response.json();
            config = { ...DEFAULT_CONFIG, ...serverConfig };
            // Sync to localStorage as backup
            localStorage.setItem(GLOW_STORAGE_KEY, JSON.stringify(config));
            return;
        }
    } catch (e) {
        console.warn('Failed to load glow config from server, trying localStorage:', e);
    }

    // Fallback to localStorage
    try {
        const raw = localStorage.getItem(GLOW_STORAGE_KEY);
        if (raw) {
            config = { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
            // Try to sync to server
            fetch('/api/glow/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(config),
            }).catch(() => {}); // Silent fail
        }
    } catch (_) { /* use defaults */ }
}

export async function saveGlowConfig() {
    // Save to server first (primary storage)
    try {
        const response = await fetch('/api/glow/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config),
        });

        if (!response.ok) {
            throw new Error('Server save failed');
        }

        // Backup to localStorage
        localStorage.setItem(GLOW_STORAGE_KEY, JSON.stringify(config));
        console.log('✓ Glow config saved to server and localStorage');
    } catch (e) {
        console.warn('Failed to save to server, using localStorage only:', e);
        // Fallback: save to localStorage only
        localStorage.setItem(GLOW_STORAGE_KEY, JSON.stringify(config));
    }

    applyGlowConfig();
    closeGlowModal();
}

// ─── Modal ────────────────────────────────────────────────────────────────────

export async function openGlowModal() {
    await loadFromStorage();
    applyGlowConfig();
    syncModalToConfig();
    document.getElementById('glowModal').style.display = 'flex';
    pauseAutoRefresh();
}

export function closeGlowModal() {
    document.getElementById('glowModal').style.display = 'none';
    resumeAutoRefresh();
}

// ─── Init ─────────────────────────────────────────────────────────────────────

export async function initGlow() {
    await loadFromStorage();
    applyGlowConfig();
    updateGlowHeaderBtn();
}

export function updateGlowHeaderBtn() {
    const btn = document.getElementById('glowToggleBtn');
    if (!btn) return;
    btn.classList.toggle('active', config.enabled);
    btn.setAttribute('aria-pressed', config.enabled ? 'true' : 'false');
}

// Quick toggle from header button (no modal)
export async function quickToggleGlow() {
    config.enabled = !config.enabled;

    // Save to server
    try {
        await fetch('/api/glow/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config),
        });
    } catch (e) {
        console.warn('Failed to save quick toggle to server:', e);
    }

    // Backup to localStorage
    localStorage.setItem(GLOW_STORAGE_KEY, JSON.stringify(config));

    applyGlowConfig();
    updateGlowHeaderBtn();
}

// ─── Modal ↔ Config sync ─────────────────────────────────────────────────────

function syncModalToConfig() {
    // Global toggle
    const globalToggle = document.getElementById('glow-global-enabled');
    if (globalToggle) globalToggle.checked = config.enabled;
    toggleSectionsVisibility(config.enabled);

    ['active', 'paused_auto', 'paused_manual', 'ui_cards', 'header'].forEach(status => {
        const s = config[status];
        const pfx = statusPrefix(status);

        setVal(`${pfx}-use-theme`, s.useThemeColor, 'checkbox');
        setVal(`${pfx}-color`,     s.color);
        setVal(`${pfx}-intensity`, s.intensity);
        setVal(`${pfx}-blur`,      s.blur);

        updateLabel(`${pfx}-intensity`, s.intensity + '%');
        updateLabel(`${pfx}-blur`,      s.blur + 'px');
        toggleColorPicker(pfx, s.useThemeColor);
        updatePreview(status);
    });
}

export function onGlobalToggle(checked) {
    config.enabled = checked;
    toggleSectionsVisibility(checked);
    applyGlowConfig();
    updateGlowHeaderBtn();
}

export function onStatusField(status, field, value) {
    const s = config[status];
    if (field === 'useThemeColor') {
        s.useThemeColor = value;
        toggleColorPicker(statusPrefix(status), value);
    } else if (field === 'color') {
        s.color = value;
    } else if (field === 'intensity') {
        s.intensity = parseInt(value);
        updateLabel(`${statusPrefix(status)}-intensity`, value + '%');
    } else if (field === 'blur') {
        s.blur = parseInt(value);
        updateLabel(`${statusPrefix(status)}-blur`, value + 'px');
    }
    applyGlowConfig();
    updatePreview(status);
}

export function resetGlowConfig() {
    config = structuredClone(DEFAULT_CONFIG);
    syncModalToConfig();
    applyGlowConfig();
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function statusPrefix(status) {
    return {
        active:        'glow-active',
        paused_auto:   'glow-auto',
        paused_manual: 'glow-manual',
        ui_cards:      'glow-ui',
        header:        'glow-header',
    }[status];
}

function setVal(id, val, type = 'value') {
    const el = document.getElementById(id);
    if (!el) return;
    if (type === 'checkbox') el.checked = val;
    else el.value = val;
}

function updateLabel(baseId, text) {
    const el = document.getElementById(baseId + '-label');
    if (el) el.textContent = text;
}

function toggleColorPicker(pfx, useTheme) {
    const wrap = document.getElementById(pfx + '-color-wrap');
    if (wrap) wrap.style.opacity = useTheme ? '0.4' : '1';
    const inp = document.getElementById(pfx + '-color');
    if (inp) inp.disabled = useTheme;
}

function toggleSectionsVisibility(enabled) {
    const sections = document.getElementById('glow-status-sections');
    if (sections) sections.style.opacity = enabled ? '1' : '0.4';
}

function updatePreview(status) {
    const s = config[status];
    const themeVarMap = {
        active:        '--color-success',
        paused_auto:   '--color-danger',
        paused_manual: '--color-warning',
        ui_cards:      '--color-primary',
        header:        '--color-primary',
    };
    const color = s.useThemeColor
        ? (getThemeColor(themeVarMap[status]) || s.color)
        : s.color;

    const shadow = config.enabled
        ? buildGlowShadow(color, s.intensity, s.blur)
        : 'none';

    const pfx = statusPrefix(status);
    const preview = document.getElementById(pfx + '-preview');
    if (preview) preview.style.boxShadow = shadow;
}
