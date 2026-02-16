/**
 * Theme Module
 *
 * Manages theme and color customization including:
 * - Loading and saving theme configurations
 * - Switching between light/dark/auto modes
 * - Managing preset themes
 * - Handling custom color selection
 * - Opening/closing theme modal
 */

import { pauseAutoRefresh, resumeAutoRefresh } from './ui.js';

let currentTheme = {
    mode: 'auto',
    preset: 'default',
    custom_colors: {},           // HSL format internally
    preset_reference: {},        // NEW: stores original preset HSL values for tinting
    world_color: null,           // HSL object instead of HEX
    world_saturation: 30,        // 0-100 slider value
    world_contrast: 0            // -50 to +50: adjusts lightness differences
};

// HSL Editor State (für die Regler unter den Color Pickern)
let activeColorPicker = null;  // {id, varName, displayName}

// Presets in HSL format (migrated from HEX for better color manipulation)
// Dark-Varianten: Rich-Black-Philosophie – desaturiert, harmonisch
const PRESET_THEMES_HSL = {
    default: {
        light: {
            '--color-primary': { h: 221, s: 83, l: 53 },
            '--color-primary-hover': { h: 224, s: 76, l: 48 },
            '--color-success': { h: 175, s: 84, l: 32 },
            '--color-success-bg': { h: 167, s: 85, l: 89 },
            '--color-warning': { h: 32, s: 95, l: 44 },
            '--color-warning-bg': { h: 48, s: 96, l: 89 },
            '--color-danger': { h: 0, s: 72, l: 51 },
            '--color-danger-bg': { h: 0, s: 93, l: 94 },
            '--color-neutral': { h: 215, s: 16, l: 47 },
            '--border-accent': { h: 221, s: 83, l: 53 }
        },
        dark: {
            '--color-primary': { h: 227, s: 100, l: 77 },
            '--color-primary-hover': { h: 222, s: 100, l: 81 },
            '--color-success': { h: 166, s: 61, l: 61 },
            '--color-success-bg': { h: 162, s: 56, l: 12 },
            '--color-warning': { h: 47, s: 79, l: 67 },
            '--color-warning-bg': { h: 37, s: 68, l: 10 },
            '--color-danger': { h: 2, s: 80, l: 70 },
            '--color-danger-bg': { h: 0, s: 47, l: 12 },
            '--color-neutral': { h: 224, s: 23, l: 68 },
            '--border-accent': { h: 227, s: 100, l: 77 },
            '--bg-page': { h: 228, s: 28, l: 7 },
            '--bg-card': { h: 227, s: 26, l: 14 },
            '--bg-subtle': { h: 227, s: 27, l: 20 },
            '--text-primary': { h: 228, s: 59, l: 93 },
            '--text-secondary': { h: 224, s: 23, l: 68 },
            '--text-tertiary': { h: 227, s: 16, l: 43 },
            '--border-default': { h: 228, s: 29, l: 24 },
            '--border-strong': { h: 228, s: 28, l: 32 }
        }
    },
    amber: {
        light: {
            '--color-primary': { h: 28, s: 92, l: 37 },
            '--color-primary-hover': { h: 28, s: 100, l: 31 },
            '--color-success': { h: 175, s: 84, l: 32 },
            '--color-success-bg': { h: 167, s: 85, l: 89 },
            '--color-warning': { h: 16, s: 92, l: 48 },
            '--color-warning-bg': { h: 32, s: 100, l: 94 },
            '--color-danger': { h: 0, s: 72, l: 51 },
            '--color-danger-bg': { h: 0, s: 93, l: 94 },
            '--color-neutral': { h: 25, s: 5, l: 45 },
            '--border-accent': { h: 28, s: 92, l: 37 }
        },
        dark: {
            '--color-primary': { h: 42, s: 100, l: 61 },
            '--color-primary-hover': { h: 48, s: 100, l: 52 },
            '--color-success': { h: 166, s: 61, l: 61 },
            '--color-success-bg': { h: 162, s: 56, l: 12 },
            '--color-warning': { h: 32, s: 100, l: 61 },
            '--color-warning-bg': { h: 35, s: 100, l: 8 },
            '--color-danger': { h: 5, s: 82, l: 65 },
            '--color-danger-bg': { h: 0, s: 47, l: 12 },
            '--color-neutral': { h: 35, s: 29, l: 49 },
            '--border-accent': { h: 42, s: 100, l: 61 },
            '--bg-page': { h: 30, s: 10, l: 8 },
            '--bg-card': { h: 33, s: 10, l: 10 },
            '--bg-subtle': { h: 32, s: 10, l: 13 },
            '--text-primary': { h: 38, s: 100, l: 85 },
            '--text-secondary': { h: 38, s: 43, l: 57 },
            '--text-tertiary': { h: 33, s: 32, l: 38 },
            '--border-default': { h: 33, s: 45, l: 15 },
            '--border-strong': { h: 40, s: 89, l: 19 }
        }
    },
    ocean: {
        light: {
            '--color-primary': { h: 188, s: 92, l: 37 },
            '--color-primary-hover': { h: 192, s: 84, l: 31 },
            '--color-success': { h: 175, s: 84, l: 32 },
            '--color-success-bg': { h: 167, s: 85, l: 89 },
            '--color-warning': { h: 197, s: 92, l: 40 },
            '--color-warning-bg': { h: 199, s: 95, l: 93 },
            '--color-danger': { h: 199, s: 94, l: 33 },
            '--color-danger-bg': { h: 214, s: 95, l: 93 },
            '--color-neutral': { h: 215, s: 16, l: 47 },
            '--border-accent': { h: 188, s: 92, l: 37 }
        },
        dark: {
            '--color-primary': { h: 187, s: 75, l: 64 },
            '--color-primary-hover': { h: 187, s: 86, l: 72 },
            '--color-success': { h: 165, s: 55, l: 64 },
            '--color-success-bg': { h: 195, s: 61, l: 9 },
            '--color-warning': { h: 200, s: 55, l: 64 },
            '--color-warning-bg': { h: 200, s: 60, l: 8 },
            '--color-danger': { h: 205, s: 45, l: 61 },
            '--color-danger-bg': { h: 210, s: 55, l: 7 },
            '--color-neutral': { h: 202, s: 36, l: 53 },
            '--border-accent': { h: 187, s: 75, l: 64 },
            '--bg-page': { h: 206, s: 10, l: 8 },
            '--bg-card': { h: 206, s: 10, l: 12 },
            '--bg-subtle': { h: 207, s: 10, l: 17 },
            '--text-primary': { h: 200, s: 76, l: 88 },
            '--text-secondary': { h: 202, s: 36, l: 56 },
            '--text-tertiary': { h: 204, s: 37, l: 37 },
            '--border-default': { h: 205, s: 48, l: 15 },
            '--border-strong': { h: 205, s: 52, l: 25 }
        }
    },
    forest: {
        light: {
            '--color-primary': { h: 142, s: 76, l: 36 },
            '--color-primary-hover': { h: 142, s: 71, l: 30 },
            '--color-success': { h: 142, s: 71, l: 30 },
            '--color-success-bg': { h: 138, s: 76, l: 91 },
            '--color-warning': { h: 42, s: 96, l: 40 },
            '--color-warning-bg': { h: 55, s: 92, l: 90 },
            '--color-danger': { h: 28, s: 92, l: 37 },
            '--color-danger-bg': { h: 48, s: 96, l: 89 },
            '--color-neutral': { h: 215, s: 16, l: 47 },
            '--border-accent': { h: 142, s: 76, l: 36 }
        },
        dark: {
            '--color-primary': { h: 132, s: 51, l: 63 },
            '--color-primary-hover': { h: 131, s: 60, l: 71 },
            '--color-success': { h: 138, s: 50, l: 68 },
            '--color-success-bg': { h: 140, s: 49, l: 7 },
            '--color-warning': { h: 49, s: 64, l: 57 },
            '--color-warning-bg': { h: 35, s: 67, l: 7 },
            '--color-danger': { h: 30, s: 45, l: 54 },
            '--color-danger-bg': { h: 34, s: 63, l: 8 },
            '--color-neutral': { h: 100, s: 16, l: 52 },
            '--border-accent': { h: 132, s: 51, l: 63 },
            '--bg-page': { h: 150, s: 10, l: 7 },
            '--bg-card': { h: 143, s: 10, l: 10 },
            '--bg-subtle': { h: 120, s: 10, l: 13 },
            '--text-primary': { h: 130, s: 35, l: 88 },
            '--text-secondary': { h: 133, s: 22, l: 56 },
            '--text-tertiary': { h: 130, s: 18, l: 36 },
            '--border-default': { h: 150, s: 39, l: 15 },
            '--border-strong': { h: 150, s: 38, l: 21 }
        }
    },
    sunset: {
        light: {
            '--color-primary': { h: 16, s: 92, l: 48 },
            '--color-primary-hover': { h: 17, s: 88, l: 40 },
            '--color-success': { h: 32, s: 95, l: 44 },
            '--color-success-bg': { h: 48, s: 96, l: 89 },
            '--color-warning': { h: 0, s: 72, l: 51 },
            '--color-warning-bg': { h: 0, s: 93, l: 94 },
            '--color-danger': { h: 343, s: 84, l: 41 },
            '--color-danger-bg': { h: 350, s: 100, l: 95 },
            '--color-neutral': { h: 215, s: 16, l: 47 },
            '--border-accent': { h: 16, s: 92, l: 48 }
        },
        dark: {
            '--color-primary': { h: 15, s: 81, l: 70 },
            '--color-primary-hover': { h: 26, s: 100, l: 80 },
            '--color-success': { h: 48, s: 58, l: 61 },
            '--color-success-bg': { h: 35, s: 64, l: 8 },
            '--color-warning': { h: 0, s: 61, l: 73 },
            '--color-warning-bg': { h: 0, s: 59, l: 10 },
            '--color-danger': { h: 345, s: 57, l: 68 },
            '--color-danger-bg': { h: 330, s: 67, l: 9 },
            '--color-neutral': { h: 15, s: 23, l: 52 },
            '--border-accent': { h: 15, s: 81, l: 70 },
            '--bg-page': { h: 30, s: 10, l: 6 },
            '--bg-card': { h: 25, s: 10, l: 10 },
            '--bg-subtle': { h: 27, s: 10, l: 13 },
            '--text-primary': { h: 24, s: 50, l: 88 },
            '--text-secondary': { h: 17, s: 31, l: 56 },
            '--text-tertiary': { h: 18, s: 25, l: 39 },
            '--border-default': { h: 30, s: 47, l: 13 },
            '--border-strong': { h: 27, s: 54, l: 19 }
        }
    },
    purple: {
        light: {
            '--color-primary': { h: 258, s: 90, l: 56 },
            '--color-primary-hover': { h: 263, s: 70, l: 50 },
            '--color-success': { h: 262, s: 83, l: 58 },
            '--color-success-bg': { h: 252, s: 87, l: 95 },
            '--color-warning': { h: 250, s: 91, l: 76 },
            '--color-warning-bg': { h: 270, s: 100, l: 98 },
            '--color-danger': { h: 271, s: 81, l: 56 },
            '--color-danger-bg': { h: 300, s: 100, l: 98 },
            '--color-neutral': { h: 215, s: 16, l: 47 },
            '--border-accent': { h: 258, s: 90, l: 56 }
        },
        dark: {
            '--color-primary': { h: 252, s: 88, l: 79 },
            '--color-primary-hover': { h: 250, s: 100, l: 85 },
            '--color-success': { h: 258, s: 59, l: 70 },
            '--color-success-bg': { h: 260, s: 53, l: 10 },
            '--color-warning': { h: 252, s: 86, l: 82 },
            '--color-warning-bg': { h: 261, s: 38, l: 9 },
            '--color-danger': { h: 320, s: 65, l: 74 },
            '--color-danger-bg': { h: 300, s: 71, l: 9 },
            '--color-neutral': { h: 252, s: 26, l: 61 },
            '--border-accent': { h: 252, s: 88, l: 79 },
            '--bg-page': { h: 252, s: 10, l: 8 },
            '--bg-card': { h: 255, s: 10, l: 13 },
            '--bg-subtle': { h: 251, s: 10, l: 17 },
            '--text-primary': { h: 252, s: 72, l: 91 },
            '--text-secondary': { h: 252, s: 32, l: 66 },
            '--text-tertiary': { h: 250, s: 22, l: 45 },
            '--border-default': { h: 253, s: 38, l: 19 },
            '--border-strong': { h: 252, s: 34, l: 26 }
        }
    }
};

// Legacy HEX format (kept temporarily for backward compatibility during migration)
const PRESET_THEMES = {
    default: {
        light: { '--color-primary': '#2563eb', '--color-primary-hover': '#1d4ed8', '--color-success': '#0d9488', '--color-success-bg': '#ccfbf1', '--color-warning': '#d97706', '--color-warning-bg': '#fef3c7', '--color-danger': '#dc2626', '--color-danger-bg': '#fee2e2', '--color-neutral': '#64748b', '--border-accent': '#2563eb' },
        // Blau-Welt: Mitternachtsblau-Anthrazit (gleich wie DARK_BASE – explizit gesetzt)
        dark: {
            '--color-primary': '#8AA4FF', '--color-primary-hover': '#A0BCFF',
            '--color-success': '#5DD8BC', '--color-success-bg': '#0D2E24',
            '--color-warning': '#EDD068', '--color-warning-bg': '#2A1D08',
            '--color-danger': '#F07A76',  '--color-danger-bg': '#2C1010',
            '--color-neutral': '#9AA4C0', '--border-accent': '#8AA4FF',
            '--bg-page': '#0D0F17', '--bg-card': '#1A1E2C', '--bg-subtle': '#252B40',
            '--text-primary': '#E4E8F8', '--text-secondary': '#9AA4C0', '--text-tertiary': '#5C6480',
            '--border-default': '#2C3350', '--border-strong': '#3B4468',
        }
    },
    amber: {
        light: { '--color-primary': '#b45309', '--color-primary-hover': '#92400e', '--color-success': '#0d9488', '--color-success-bg': '#ccfbf1', '--color-warning': '#ea580c', '--color-warning-bg': '#ffedd5', '--color-danger': '#dc2626', '--color-danger-bg': '#fee2e2', '--color-neutral': '#78716c', '--border-accent': '#b45309' },
        // Amber-Welt: Radix amberDark Scale – warm, golden
        dark: {
            '--color-primary': '#FFC53D', '--color-primary-hover': '#FFD60A',
            '--color-success': '#5DD8BC', '--color-success-bg': '#0D2E24',
            '--color-warning': '#FF9A3C', '--color-warning-bg': '#2A1800',
            '--color-danger': '#F07060',  '--color-danger-bg': '#2C1010',
            '--color-neutral': '#A0885A', '--border-accent': '#FFC53D',
            '--bg-page': '#16120E', '--bg-card': '#221A0F', '--bg-subtle': '#2E2214',
            '--text-primary': '#FFE7B3', '--text-secondary': '#C8A060', '--text-tertiary': '#806840',
            '--border-default': '#3A2C15', '--border-strong': '#5C3D05',
        }
    },
    ocean: {
        light: { '--color-primary': '#0891b2', '--color-primary-hover': '#0e7490', '--color-success': '#0d9488', '--color-success-bg': '#ccfbf1', '--color-warning': '#0284c7', '--color-warning-bg': '#e0f2fe', '--color-danger': '#0369a1', '--color-danger-bg': '#dbeafe', '--color-neutral': '#64748b', '--border-accent': '#0891b2' },
        // Ocean-Welt: Tiefsee-Blau – kühl, dunkel, tief
        dark: {
            '--color-primary': '#60D8EC', '--color-primary-hover': '#80E4F4',
            '--color-success': '#70D8B8', '--color-success-bg': '#082028',
            '--color-warning': '#78B8D8', '--color-warning-bg': '#081828',
            '--color-danger': '#70A8D0',  '--color-danger-bg': '#081020',
            '--color-neutral': '#5898B8', '--border-accent': '#60D8EC',
            '--bg-page': '#091520', '--bg-card': '#0E2030', '--bg-subtle': '#142840',
            '--text-primary': '#C8E8F8', '--text-secondary': '#6898B8', '--text-tertiary': '#3A6080',
            '--border-default': '#163040', '--border-strong': '#1E4060',
        }
    },
    forest: {
        light: { '--color-primary': '#16a34a', '--color-primary-hover': '#15803d', '--color-success': '#15803d', '--color-success-bg': '#dcfce7', '--color-warning': '#ca8a04', '--color-warning-bg': '#fef9c3', '--color-danger': '#b45309', '--color-danger-bg': '#fef3c7', '--color-neutral': '#64748b', '--border-accent': '#16a34a' },
        // Forest-Welt: Dunkelwald – moosgrün, erdgetönt
        dark: {
            '--color-primary': '#7ACC88', '--color-primary-hover': '#96DC9E',
            '--color-success': '#8ED898', '--color-success-bg': '#091A0D',
            '--color-warning': '#D8B848', '--color-warning-bg': '#1E1806',
            '--color-danger': '#CCA050',  '--color-danger-bg': '#1A1006',
            '--color-neutral': '#7A9870', '--border-accent': '#7ACC88',
            '--bg-page': '#0A1410', '--bg-card': '#121E16', '--bg-subtle': '#182816',
            '--text-primary': '#D0E8D4', '--text-secondary': '#78A880', '--text-tertiary': '#486850',
            '--border-default': '#1A3020', '--border-strong': '#244030',
        }
    },
    sunset: {
        light: { '--color-primary': '#ea580c', '--color-primary-hover': '#c2410c', '--color-success': '#d97706', '--color-success-bg': '#fef3c7', '--color-warning': '#dc2626', '--color-warning-bg': '#fee2e2', '--color-danger': '#be123c', '--color-danger-bg': '#ffe4e6', '--color-neutral': '#64748b', '--border-accent': '#ea580c' },
        // Sunset-Welt: Glut & Abendhimmel – warm, rotbraun
        dark: {
            '--color-primary': '#F09878', '--color-primary-hover': '#FFBA98',
            '--color-success': '#D8C060', '--color-success-bg': '#201608',
            '--color-warning': '#E89090', '--color-warning-bg': '#280C0C',
            '--color-danger': '#D86888',  '--color-danger-bg': '#200A10',
            '--color-neutral': '#A07868', '--border-accent': '#F09878',
            '--bg-page': '#140C08', '--bg-card': '#201410', '--bg-subtle': '#2C1C14',
            '--text-primary': '#F0DDD0', '--text-secondary': '#B87868', '--text-tertiary': '#805848',
            '--border-default': '#301810', '--border-strong': '#4A2418',
        }
    },
    purple: {
        light: { '--color-primary': '#7c3aed', '--color-primary-hover': '#6d28d9', '--color-success': '#8b5cf6', '--color-success-bg': '#ede9fe', '--color-warning': '#a78bfa', '--color-warning-bg': '#f5f3ff', '--color-danger': '#9333ea', '--color-danger-bg': '#faf5ff', '--color-neutral': '#64748b', '--border-accent': '#7c3aed' },
        // Purple-Welt: Tief-Indigo – dunkel, violett-kosmisch
        dark: {
            '--color-primary': '#B8A0F8', '--color-primary-hover': '#CEB8FF',
            '--color-success': '#A080E8', '--color-success-bg': '#140A28',
            '--color-warning': '#CCB0F8', '--color-warning-bg': '#100A22',
            '--color-danger': '#E890C8',  '--color-danger-bg': '#1A0820',
            '--color-neutral': '#8878B8', '--border-accent': '#B8A0F8',
            '--bg-page': '#0E0C18', '--bg-card': '#16122A', '--bg-subtle': '#201838',
            '--text-primary': '#E0D8F8', '--text-secondary': '#9888C8', '--text-tertiary': '#605888',
            '--border-default': '#281E40', '--border-strong': '#362A58',
        }
    }
};

// Gibt die richtigen Preset-Farben für den aktuellen Mode zurück
// Returns preset colors in HSL format (NEW: migrated to HSL)
export function getPresetColors(presetName, mode) {
    const preset = PRESET_THEMES_HSL[presetName];
    if (!preset) return {};
    // 'auto' behaves like 'light' – CSS media query handles dark mode
    return mode === 'dark' ? preset.dark : preset.light;
}

// Returns preset colors in HEX format (for backward compatibility)
export function getPresetColorsHex(presetName, mode) {
    const hslColors = getPresetColors(presetName, mode);
    const hexColors = {};
    for (const [varName, hsl] of Object.entries(hslColors)) {
        hexColors[varName] = hslToHex(hsl);
    }
    return hexColors;
}

export async function openFarbenModal() {
    document.getElementById('farbenModal').style.display = 'flex';
    await loadCurrentTheme();
    pauseAutoRefresh();
}

export function closeFarbenModal() {
    document.getElementById('farbenModal').style.display = 'none';
    resumeAutoRefresh();
}

// ─── Migration Utilities ────────────────────────────────────────────────────

/**
 * Migrates theme from old HEX format to new HSL format
 * @param {Object} loadedTheme - Theme object loaded from backend
 * @returns {Object} Migrated theme with HSL colors
 */
function migrateThemeFormat(loadedTheme) {
    const migrated = {
        mode: loadedTheme.mode || 'auto',
        preset: loadedTheme.preset || 'default',
        custom_colors: {},
        preset_reference: {},
        world_color: null,
        world_saturation: loadedTheme.world_saturation ?? 30,
        world_contrast: loadedTheme.world_contrast ?? 0,
    };

    // Check if HSL format already exists
    if (loadedTheme.custom_colors_hsl) {
        // New format: use HSL directly
        migrated.custom_colors = {};
        for (const [varName, hsl] of Object.entries(loadedTheme.custom_colors_hsl)) {
            migrated.custom_colors[varName] = cloneHSL(hsl);
        }
    } else if (loadedTheme.custom_colors) {
        // Legacy format: convert HEX to HSL
        for (const [varName, hexValue] of Object.entries(loadedTheme.custom_colors)) {
            if (typeof hexValue === 'string' && hexValue.startsWith('#')) {
                migrated.custom_colors[varName] = hexToHSL(hexValue);
            }
        }
    }

    // Load or generate preset_reference
    if (loadedTheme.preset_reference_hsl) {
        migrated.preset_reference = {};
        for (const [varName, hsl] of Object.entries(loadedTheme.preset_reference_hsl)) {
            migrated.preset_reference[varName] = cloneHSL(hsl);
        }
    } else if (migrated.preset && migrated.preset !== 'custom') {
        // Generate from preset definition
        const presetColors = getPresetColors(migrated.preset, migrated.mode);
        migrated.preset_reference = {};
        for (const [varName, hsl] of Object.entries(presetColors)) {
            migrated.preset_reference[varName] = cloneHSL(hsl);
        }
    }

    // Migrate world_color
    if (loadedTheme.world_color) {
        if (typeof loadedTheme.world_color === 'object' && 'h' in loadedTheme.world_color) {
            // Already HSL
            migrated.world_color = cloneHSL(loadedTheme.world_color);
        } else if (typeof loadedTheme.world_color === 'string') {
            // HEX → HSL
            migrated.world_color = hexToHSL(loadedTheme.world_color);
        }
    }

    return migrated;
}

// ─── Theme Loading ──────────────────────────────────────────────────────────

export async function loadCurrentTheme() {
    try {
        const response = await fetch('/api/theme');
        const loadedTheme = await response.json();

        // Migrate theme format (HEX → HSL if needed)
        currentTheme = migrateThemeFormat(loadedTheme);

        // Update mode buttons
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === currentTheme.mode);
        });

        // Update preset cards
        document.querySelectorAll('.preset-card').forEach(card => {
            card.classList.toggle('selected', card.dataset.preset === currentTheme.preset);
        });

        // Show/hide custom colors
        document.getElementById('customColorsSection').style.display =
            currentTheme.preset === 'custom' ? 'block' : 'none';

        // Restore world-color + saturation pickers
        const worldEl = document.getElementById('world-color');
        if (worldEl) {
            // Convert HSL to HEX for color picker
            const worldColorHSL = currentTheme.world_color
                || currentTheme.custom_colors?.['--bg-page']
                || { h: 225, s: 30, l: 8 };
            worldEl.value = hslToHex(worldColorHSL);
        }
        const satEl = document.getElementById('world-saturation');
        if (satEl && currentTheme.world_saturation != null) {
            satEl.value = currentTheme.world_saturation;
            const satLabel = document.getElementById('world-sat-val');
            if (satLabel) satLabel.textContent = Math.round(currentTheme.world_saturation) + '%';
        }

        const contrastEl = document.getElementById('world-contrast');
        if (contrastEl && currentTheme.world_contrast != null) {
            contrastEl.value = currentTheme.world_contrast;
            const contrastLabel = document.getElementById('world-contrast-val');
            if (contrastLabel) {
                const val = Math.round(currentTheme.world_contrast);
                contrastLabel.textContent = (val > 0 ? '+' : '') + val + '%';
            }
        }

        // Populate color pickers with current values (HSL → HEX conversion)
        if (currentTheme.custom_colors) {
            const pickerMap = {
                'color-primary': '--color-primary',
                'color-primary-hover': '--color-primary-hover',
                'color-success': '--color-success',
                'color-warning': '--color-warning',
                'color-danger': '--color-danger',
                'color-neutral': '--color-neutral',
                'border-accent': '--border-accent',
                'bg-page': '--bg-page',
                'bg-card': '--bg-card',
                'bg-subtle': '--bg-subtle',
                'text-primary': '--text-primary',
                'text-secondary': '--text-secondary',
                'text-tertiary': '--text-tertiary',
                'border-default': '--border-default',
                'border-strong': '--border-strong',
            };
            Object.entries(pickerMap).forEach(([id, varName]) => {
                const el = document.getElementById(id);
                const hsl = currentTheme.custom_colors[varName];
                if (el && hsl) {
                    // Convert HSL to HEX for color picker input
                    const hexValue = hslToHex(hsl);
                    el.value = hexValue;

                    // Update swatch display
                    updateColorSwatch(varName, hexValue);
                }
            });

            // Attach HSL editor activation handlers (native picker bleibt erhalten)
            Object.entries(pickerMap).forEach(([id, varName]) => {
                const el = document.getElementById(id);
                if (el) {
                    const labelEl = el.parentElement.querySelector('label');
                    const displayName = labelEl ? labelEl.textContent : varName;

                    // Aktiviere HSL Editor wenn Picker geklickt wird
                    el.addEventListener('click', () => {
                        activateHSLEditor(id, varName, displayName);
                    });

                    // Aktiviere auch bei Focus (Keyboard Navigation)
                    el.addEventListener('focus', () => {
                        activateHSLEditor(id, varName, displayName);
                    });

                    // Sync HSL sliders wenn Farbe im nativen Picker geändert wird
                    el.addEventListener('input', () => {
                        if (activeColorPicker && activeColorPicker.id === id) {
                            const hsl = hexToHSL(el.value);
                            populateHSLSliders(hsl, displayName);
                        }
                    });
                }
            });
        }

    } catch (error) {
        console.error('Fehler beim Laden des Themes:', error);
    }
}

export function setThemeMode(mode) {
    currentTheme.mode = mode;
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    if (currentTheme.preset && currentTheme.preset !== 'custom') {
        currentTheme.custom_colors = getPresetColors(currentTheme.preset, mode);
    }
    applyThemeToDOM(currentTheme.custom_colors || {}, mode);
}

export function selectPreset(name) {
    currentTheme.preset = name;

    // Get preset colors in HSL format
    const presetHSL = getPresetColors(name, currentTheme.mode);

    // Deep clone to custom_colors (user can modify)
    currentTheme.custom_colors = {};
    for (const [varName, hsl] of Object.entries(presetHSL)) {
        currentTheme.custom_colors[varName] = cloneHSL(hsl);
    }

    // Store preset reference for saturation calculations (CRITICAL for zero-jump)
    currentTheme.preset_reference = {};
    for (const [varName, hsl] of Object.entries(presetHSL)) {
        currentTheme.preset_reference[varName] = cloneHSL(hsl);
    }

    // ZERO-JUMP: Set saturation slider to 100% (meaning "100% of preset saturation")
    currentTheme.world_saturation = 100;
    // Reset contrast to 0 (no modification)
    currentTheme.world_contrast = 0;

    // Update UI
    document.querySelectorAll('.preset-card').forEach(card => {
        card.classList.toggle('selected', card.dataset.preset === name);
    });

    document.getElementById('customColorsSection').style.display = 'none';

    // Apply to DOM (convert HSL to HEX for CSS variables)
    applyThemeToDOM(currentTheme.custom_colors, currentTheme.mode);
}

export function selectCustom() {
    currentTheme.preset = 'custom';

    // Update UI
    document.querySelectorAll('.preset-card').forEach(card => {
        card.classList.toggle('selected', card.dataset.preset === 'custom');
    });
    document.getElementById('customColorsSection').style.display = 'block';

    // ZERO-JUMP LOGIC: If custom_colors is empty or matches a preset,
    // populate it from the current preset's values
    if (!currentTheme.custom_colors || Object.keys(currentTheme.custom_colors).length === 0) {
        // Initialize from default preset
        const defaultPreset = getPresetColors('default', currentTheme.mode);
        currentTheme.custom_colors = {};
        for (const [varName, hsl] of Object.entries(defaultPreset)) {
            currentTheme.custom_colors[varName] = cloneHSL(hsl);
        }
        currentTheme.preset_reference = {};
        for (const [varName, hsl] of Object.entries(defaultPreset)) {
            currentTheme.preset_reference[varName] = cloneHSL(hsl);
        }
    }

    // ZERO-JUMP: Set saturation slider to 100% (meaning "100% of preset saturation")
    // This ensures the slider position matches the current preset's saturation without visual change
    if (currentTheme.world_saturation === undefined || currentTheme.world_saturation === null) {
        currentTheme.world_saturation = 100;
    }

    // Sync ALL pickers to current custom_colors (HSL → HEX for input value)
    const pickerMap = {
        'color-primary': '--color-primary',
        'color-primary-hover': '--color-primary-hover',
        'color-success': '--color-success',
        'color-warning': '--color-warning',
        'color-danger': '--color-danger',
        'color-neutral': '--color-neutral',
        'border-accent': '--border-accent',
        'bg-page': '--bg-page',
        'bg-card': '--bg-card',
        'bg-subtle': '--bg-subtle',
        'text-primary': '--text-primary',
        'text-secondary': '--text-secondary',
        'text-tertiary': '--text-tertiary',
        'border-default': '--border-default',
        'border-strong': '--border-strong',
    };

    Object.entries(pickerMap).forEach(([id, varName]) => {
        const el = document.getElementById(id);
        const hsl = currentTheme.custom_colors[varName];
        if (el && hsl) {
            el.value = hslToHex(hsl);
        }
    });

    // Sync world-color picker to bg-page
    const worldEl = document.getElementById('world-color');
    if (worldEl) {
        const bgPageHSL = currentTheme.custom_colors['--bg-page']
            || currentTheme.world_color
            || { h: 225, s: 30, l: 8 };

        worldEl.value = hslToHex(bgPageHSL);
        currentTheme.world_color = cloneHSL(bgPageHSL);
    }

    // Sync saturation slider
    const satEl = document.getElementById('world-saturation');
    if (satEl) {
        // Use stored saturation value, or default to 100% (full preset saturation)
        const sat = currentTheme.world_saturation ?? 100;

        satEl.value = sat;
        const satLabel = document.getElementById('world-sat-val');
        if (satLabel) satLabel.textContent = Math.round(sat) + '%';
    }

    // Sync contrast slider
    const contrastEl = document.getElementById('world-contrast');
    if (contrastEl) {
        const contrast = currentTheme.world_contrast ?? 0;
        contrastEl.value = contrast;
        const contrastLabel = document.getElementById('world-contrast-val');
        if (contrastLabel) contrastLabel.textContent = (contrast > 0 ? '+' : '') + Math.round(contrast) + '%';
    }
}

export function updateColor(variable, value) {
    if (!currentTheme.custom_colors) currentTheme.custom_colors = {};

    // HEX Input → HSL speichern (intern HSL, extern HEX für Picker)
    const hsl = hexToHSL(value);
    currentTheme.custom_colors[variable] = hsl;

    // DOM aktualisieren (HEX für CSS-Variable)
    document.documentElement.style.setProperty(variable, value);

    // Update swatch color
    updateColorSwatch(variable, value);

    // Sync HSL sliders if this color is active
    if (activeColorPicker && activeColorPicker.varName === variable) {
        populateHSLSliders(hsl, activeColorPicker.displayName);
    }
}

/**
 * Wählt eine Farbe zum Bearbeiten aus (öffnet native Picker + HSL Editor)
 */
export function selectColorForEditing(pickerId, varName, displayName) {
    if (currentTheme.preset !== 'custom') return;

    // Aktiviere HSL Editor
    activateHSLEditor(pickerId, varName, displayName);

    // Markiere aktives Element
    document.querySelectorAll('.color-selection-item').forEach(item => {
        item.classList.remove('active');
    });
    const activeItem = document.querySelector(`[onclick="selectColorForEditing('${pickerId}', '${varName}', '${displayName}')"]`);
    if (activeItem) activeItem.classList.add('active');

    // Zeige Custom Color Picker Widget an
    showCustomColorPicker(pickerId, varName, displayName);
}

/**
 * Zeigt das Custom Color Picker Widget an
 */
function showCustomColorPicker(pickerId, varName, displayName) {
    const widget = document.getElementById('customColorPickerWidget');
    if (!widget) return;

    // Widget anzeigen
    widget.style.display = 'block';

    // Aktuelle Farbe laden und Widget aktualisieren
    const currentHSL = currentTheme.custom_colors[varName];
    if (currentHSL) {
        updateColorPickerWidget(currentHSL);
    }

    // Initialize canvas if not done yet
    initializeColorPickerCanvas();
}

/**
 * Initialisiert das Color Picker Canvas
 */
function initializeColorPickerCanvas() {
    const canvas = document.getElementById('colorPickerCanvas');
    if (!canvas || canvas.dataset.initialized) return;

    const ctx = canvas.getContext('2d');
    const crosshair = document.getElementById('colorPickerCrosshair');

    // Get current hue from slider
    const getCurrentHue = () => {
        const hueSlider = document.getElementById('hsl-hue-slider');
        return hueSlider ? parseInt(hueSlider.value) : 0;
    };

    // Draw gradient based on hue
    const drawGradient = (hue) => {
        const width = canvas.width;
        const height = canvas.height;

        // Create horizontal white to color gradient
        const gradientH = ctx.createLinearGradient(0, 0, width, 0);
        gradientH.addColorStop(0, '#fff');
        gradientH.addColorStop(1, `hsl(${hue}, 100%, 50%)`);

        ctx.fillStyle = gradientH;
        ctx.fillRect(0, 0, width, height);

        // Create vertical transparent to black gradient
        const gradientV = ctx.createLinearGradient(0, 0, 0, height);
        gradientV.addColorStop(0, 'rgba(0,0,0,0)');
        gradientV.addColorStop(1, 'rgba(0,0,0,1)');

        ctx.fillStyle = gradientV;
        ctx.fillRect(0, 0, width, height);
    };

    // Initial draw
    drawGradient(getCurrentHue());

    // Mouse event handler
    const handleMouseEvent = (e) => {
        if (!activeColorPicker) return;

        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // Calculate saturation and lightness from position
        const saturation = Math.round((x / rect.width) * 100);
        const lightness = Math.round(100 - (y / rect.height) * 100);
        const hue = getCurrentHue();

        // Update crosshair position
        if (crosshair) {
            crosshair.style.left = x + 'px';
            crosshair.style.top = y + 'px';
            crosshair.style.display = 'block';
        }

        // Update HSL sliders
        const satSlider = document.getElementById('hsl-saturation-slider');
        const lightSlider = document.getElementById('hsl-lightness-slider');

        if (satSlider) {
            satSlider.value = saturation;
            document.getElementById('hsl-saturation-val').textContent = saturation + '%';
        }
        if (lightSlider) {
            lightSlider.value = lightness;
            document.getElementById('hsl-lightness-val').textContent = lightness + '%';
        }

        // Update theme
        const newHSL = { h: hue, s: saturation, l: lightness };
        currentTheme.custom_colors[activeColorPicker.varName] = cloneHSL(newHSL);

        // Convert to HEX and update
        const hexValue = hslToHex(newHSL);
        const pickerEl = document.getElementById(activeColorPicker.id);
        if (pickerEl) pickerEl.value = hexValue;
        document.documentElement.style.setProperty(activeColorPicker.varName, hexValue);
        updateColorSwatch(activeColorPicker.varName, hexValue);
        updateHSLPreview(newHSL);
    };

    // Mouse down to start picking
    let isPicking = false;
    canvas.addEventListener('mousedown', (e) => {
        isPicking = true;
        handleMouseEvent(e);
    });

    canvas.addEventListener('mousemove', (e) => {
        if (isPicking) {
            handleMouseEvent(e);
        }
    });

    canvas.addEventListener('mouseup', () => {
        isPicking = false;
    });

    canvas.addEventListener('mouseleave', () => {
        isPicking = false;
    });

    // Redraw when hue slider changes
    const hueSlider = document.getElementById('hsl-hue-slider');
    if (hueSlider) {
        hueSlider.addEventListener('input', () => {
            drawGradient(getCurrentHue());
        });
    }

    canvas.dataset.initialized = 'true';
}

/**
 * Aktualisiert das Color Picker Widget mit einer Farbe
 */
function updateColorPickerWidget(hsl) {
    const canvas = document.getElementById('colorPickerCanvas');
    const crosshair = document.getElementById('colorPickerCrosshair');
    if (!canvas || !crosshair) return;

    // Update crosshair position based on saturation and lightness
    const rect = canvas.getBoundingClientRect();
    const x = (hsl.s / 100) * rect.width;
    const y = ((100 - hsl.l) / 100) * rect.height;

    crosshair.style.left = x + 'px';
    crosshair.style.top = y + 'px';
    crosshair.style.display = 'block';
}

/**
 * Aktualisiert Farb-Swatch Anzeige
 */
function updateColorSwatch(varName, hexValue) {
    // Convert varName to swatch ID (e.g., '--color-primary' -> 'swatch-color-primary')
    const swatchId = 'swatch-' + varName.replace('--', '').replace(/-/g, '-');
    const swatch = document.getElementById(swatchId);
    if (swatch) {
        swatch.style.backgroundColor = hexValue;
    }
}

/**
 * Aktiviert HSL-Regler für einen Color Picker
 */
export function activateHSLEditor(pickerId, varName, displayName) {
    if (currentTheme.preset !== 'custom') return;

    activeColorPicker = { id: pickerId, varName, displayName };

    // Get current HSL value
    const currentHSL = currentTheme.custom_colors[varName];
    if (!currentHSL) {
        console.warn(`No HSL value found for ${varName}`);
        return;
    }

    // Populate sliders
    populateHSLSliders(currentHSL, displayName);

    // Show editor section
    const editorSection = document.getElementById('hslEditorSection');
    if (editorSection) {
        editorSection.style.display = 'block';
        editorSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

/**
 * Befüllt HSL-Slider mit Werten
 */
function populateHSLSliders(hsl, displayName) {
    const colorNameEl = document.getElementById('hslEditorColorName');
    if (colorNameEl) colorNameEl.textContent = displayName;

    const hueSlider = document.getElementById('hsl-hue-slider');
    const satSlider = document.getElementById('hsl-saturation-slider');
    const lightSlider = document.getElementById('hsl-lightness-slider');

    if (hueSlider) {
        hueSlider.value = hsl.h;
        const hueVal = document.getElementById('hsl-hue-val');
        if (hueVal) hueVal.textContent = hsl.h + '°';
    }
    if (satSlider) {
        satSlider.value = hsl.s;
        const satVal = document.getElementById('hsl-saturation-val');
        if (satVal) satVal.textContent = hsl.s + '%';
    }
    if (lightSlider) {
        lightSlider.value = hsl.l;
        const lightVal = document.getElementById('hsl-lightness-val');
        if (lightVal) lightVal.textContent = hsl.l + '%';
    }

    updateHSLPreview(hsl);
}

/**
 * Update-Handler für HSL-Slider
 */
export function updateHSLFromSliders() {
    if (!activeColorPicker) return;

    // Read slider values
    const h = parseInt(document.getElementById('hsl-hue-slider').value);
    const s = parseInt(document.getElementById('hsl-saturation-slider').value);
    const l = parseInt(document.getElementById('hsl-lightness-slider').value);

    // Update displays
    const hueVal = document.getElementById('hsl-hue-val');
    const satVal = document.getElementById('hsl-saturation-val');
    const lightVal = document.getElementById('hsl-lightness-val');

    if (hueVal) hueVal.textContent = h + '°';
    if (satVal) satVal.textContent = s + '%';
    if (lightVal) lightVal.textContent = l + '%';

    // Create HSL object
    const newHSL = { h, s, l };

    // Update preview
    updateHSLPreview(newHSL);

    // Update theme storage
    currentTheme.custom_colors[activeColorPicker.varName] = cloneHSL(newHSL);

    // Convert to HEX and update picker + DOM
    const hexValue = hslToHex(newHSL);
    const pickerEl = document.getElementById(activeColorPicker.id);
    if (pickerEl) pickerEl.value = hexValue;
    document.documentElement.style.setProperty(activeColorPicker.varName, hexValue);
}

/**
 * Aktualisiert Preview-Anzeige
 */
function updateHSLPreview(hsl) {
    const hexValue = hslToHex(hsl);
    const hslString = `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;

    const swatch = document.getElementById('hslPreviewSwatch');
    if (swatch) swatch.style.backgroundColor = hexValue;

    const hslDisplay = document.getElementById('hslValueDisplay');
    if (hslDisplay) hslDisplay.textContent = hslString;

    const hexDisplay = document.getElementById('hexValueDisplay');
    if (hexDisplay) hexDisplay.textContent = hexValue;
}

const DARK_BASE = {
    // Mitternachtsblau-Elevation – neutrale Basis für alle Presets
    '--bg-page': '#0D0F17', '--bg-card': '#1A1E2C', '--bg-subtle': '#252B40',
    // Lavendelweiß-Hierarchie
    '--text-primary': '#E4E8F8', '--text-secondary': '#9AA4C0', '--text-tertiary': '#5C6480',
    // Borders mit Indigo-Essenz
    '--border-default': '#2C3350', '--border-strong': '#3B4468', '--border-accent': '#8AA4FF',
    // Status-Backgrounds
    '--color-success-bg': '#0D2E24', '--color-warning-bg': '#2A1D08', '--color-danger-bg': '#2C1010'
};
const LIGHT_BASE = {
    '--bg-page': '#f8fafc', '--bg-card': '#ffffff', '--bg-subtle': '#f1f5f9',
    '--text-primary': '#1e293b', '--text-secondary': '#64748b', '--text-tertiary': '#94a3b8',
    '--border-default': '#e2e8f0', '--border-strong': '#cbd5e1', '--border-accent': '#2563eb',
    '--color-success-bg': '#ccfbf1', '--color-warning-bg': '#fef3c7', '--color-danger-bg': '#fee2e2'
};
const ALL_THEME_VARS = [
    '--color-primary', '--color-primary-hover', '--color-success', '--color-success-bg',
    '--color-warning', '--color-warning-bg', '--color-danger', '--color-danger-bg',
    '--color-neutral', '--bg-page', '--bg-card', '--bg-subtle',
    '--text-primary', '--text-secondary', '--text-tertiary',
    '--border-default', '--border-strong', '--border-accent'
];

export function applyThemeToDOM(colors, mode) {
    const root = document.documentElement;

    // Convert HSL colors to HEX for CSS variables
    const hexColors = {};
    for (const [varName, colorValue] of Object.entries(colors)) {
        // Support both HSL objects and legacy HEX strings
        if (typeof colorValue === 'object' && 'h' in colorValue) {
            hexColors[varName] = hslToHex(colorValue);
        } else if (typeof colorValue === 'string') {
            hexColors[varName] = colorValue; // Legacy HEX
        }
    }

    // Auto mode: remove inline overrides, let CSS media queries work
    if (mode === 'auto') {
        ALL_THEME_VARS.forEach(v => root.style.removeProperty(v));
        document.body.classList.remove('theme-light', 'theme-dark');

        // Apply preset colors as HEX
        Object.entries(hexColors).forEach(([variable, value]) => {
            root.style.setProperty(variable, value);
        });
        return;
    }

    // Light/Dark: Apply base colors first
    const base = mode === 'dark' ? DARK_BASE : LIGHT_BASE;
    Object.entries(base).forEach(([k, v]) => root.style.setProperty(k, v));

    // Apply preset/custom colors on top (HEX format)
    Object.entries(hexColors).forEach(([variable, value]) => {
        root.style.setProperty(variable, value);
    });

    // Update body classes
    document.body.classList.remove('theme-light', 'theme-dark');
    if (mode === 'light') document.body.classList.add('theme-light');
    if (mode === 'dark') document.body.classList.add('theme-dark');
}

export async function saveTheme() {
    try {
        // Prepare colors to save (merge preset colors if needed)
        const colorsHSL = currentTheme.preset && currentTheme.preset !== 'custom'
            ? { ...getPresetColors(currentTheme.preset, currentTheme.mode), ...(currentTheme.custom_colors || {}) }
            : (currentTheme.custom_colors || {});

        // Create dual-format payload for backward compatibility
        const customColorsHex = {};
        const customColorsHSL = {};

        for (const [varName, hsl] of Object.entries(colorsHSL)) {
            if (typeof hsl === 'object' && 'h' in hsl) {
                customColorsHex[varName] = hslToHex(hsl);
                customColorsHSL[varName] = cloneHSL(hsl);
            }
        }

        // Clone preset_reference for payload
        const presetReferenceHSL = {};
        if (currentTheme.preset_reference) {
            for (const [varName, hsl] of Object.entries(currentTheme.preset_reference)) {
                if (typeof hsl === 'object' && 'h' in hsl) {
                    presetReferenceHSL[varName] = cloneHSL(hsl);
                }
            }
        }

        const payload = {
            format_version: '2.0',
            mode: currentTheme.mode,
            preset: currentTheme.preset,

            // Backward compatibility: HEX format
            custom_colors: customColorsHex,

            // New format: HSL
            custom_colors_hsl: customColorsHSL,
            preset_reference_hsl: presetReferenceHSL,
            world_color: currentTheme.world_color ? cloneHSL(currentTheme.world_color) : null,
            world_saturation: currentTheme.world_saturation,
            world_contrast: currentTheme.world_contrast,
        };

        const response = await fetch('/api/theme/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await response.json();
        if (result.success) {
            alert('✅ Theme gespeichert');
            closeFarbenModal();
        } else {
            alert('❌ Fehler: ' + (result.error || 'Unbekannt'));
        }
    } catch (error) {
        alert('❌ Netzwerkfehler');
        console.error(error);
    }
}

export async function resetTheme() {
    if (!confirm('Theme auf Default zurücksetzen?')) return;
    selectPreset('default');
    setThemeMode('auto');
    await saveTheme();
}

// ─── HSL Utilities ──────────────────────────────────────────────────────────

function hexToHSL(hex) {
    // Add validation for malformed HEX
    if (!hex || typeof hex !== 'string' || !hex.match(/^#[0-9A-Fa-f]{6}$/)) {
        console.warn(`Invalid HEX color: ${hex}, defaulting to black`);
        hex = '#000000';
    }

    let r = parseInt(hex.slice(1, 3), 16) / 255;
    let g = parseInt(hex.slice(3, 5), 16) / 255;
    let b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;
    if (max === min) {
        h = s = 0;
    } else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
            case g: h = ((b - r) / d + 2) / 6; break;
            case b: h = ((r - g) / d + 4) / 6; break;
        }
    }
    return {
        h: Math.round(h * 360),
        s: Math.round(s * 100),
        l: Math.round(l * 100)
    };
}

function hslToHex(h, s, l) {
    // Add support for object input
    if (typeof h === 'object') {
        ({ h, s, l } = h);
    }

    s = Math.max(0, Math.min(100, s));
    l = Math.max(0, Math.min(100, l));
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    const toHex = x => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0');
    return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

/**
 * Converts HSL object to CSS hsl() string
 * @param {Object} hsl - {h, s, l}
 * @returns {string} - "hsl(h, s%, l%)"
 */
function hslToCSS(hsl) {
    if (!hsl || typeof hsl !== 'object') {
        console.warn('Invalid HSL object:', hsl);
        return 'hsl(0, 0%, 0%)';
    }
    const { h, s, l } = hsl;
    return `hsl(${h}, ${s}%, ${l}%)`;
}

/**
 * Deep clones an HSL object
 */
function cloneHSL(hsl) {
    if (!hsl) return null;
    return { h: hsl.h, s: hsl.s, l: hsl.l };
}

/**
 * Validates HSL object
 */
function isValidHSL(hsl) {
    return hsl &&
           typeof hsl === 'object' &&
           typeof hsl.h === 'number' && hsl.h >= 0 && hsl.h <= 360 &&
           typeof hsl.s === 'number' && hsl.s >= 0 && hsl.s <= 100 &&
           typeof hsl.l === 'number' && hsl.l >= 0 && hsl.l <= 100;
}

/**
 * Converts any color format to HSL object
 * Accepts: HEX string, HSL object, or HSL-like object from JSON
 */
function normalizeToHSL(color) {
    if (!color) return { h: 0, s: 0, l: 0 };

    // Already HSL object
    if (typeof color === 'object' && 'h' in color) {
        return isValidHSL(color) ? cloneHSL(color) : { h: 0, s: 0, l: 0 };
    }

    // HEX string
    if (typeof color === 'string' && color.startsWith('#')) {
        return hexToHSL(color);
    }

    console.warn('Unknown color format:', color);
    return { h: 0, s: 0, l: 0 };
}

// Derives all bg/text/border world variables from a single base dark color
export function generateWorldFromColor(baseHex) {
    const baseHSL = hexToHSL(baseHex);
    const { h } = baseHSL;

    // Store base color in HSL format
    currentTheme.world_color = cloneHSL(baseHSL);

    // Slider-Werte (Saturation 0-100, Contrast -50 to +50)
    const satEl = document.getElementById('world-saturation');
    const satValue = satEl ? parseFloat(satEl.value) : 100;
    currentTheme.world_saturation = satValue;

    const contrastEl = document.getElementById('world-contrast');
    const contrastValue = contrastEl ? parseFloat(contrastEl.value) : 0;
    currentTheme.world_contrast = contrastValue;

    // MODERN TINTING ALGORITHM - kontinuierlich für alle Werte 0-100%:
    // Get reference colors from preset_reference (CRITICAL for zero-jump)
    const refBgPage = currentTheme.preset_reference?.['--bg-page'];
    const refBgCard = currentTheme.preset_reference?.['--bg-card'];
    const refBgSubtle = currentTheme.preset_reference?.['--bg-subtle'];
    const refTextPrimary = currentTheme.preset_reference?.['--text-primary'];
    const refTextSecondary = currentTheme.preset_reference?.['--text-secondary'];
    const refTextTertiary = currentTheme.preset_reference?.['--text-tertiary'];
    const refBorderDefault = currentTheme.preset_reference?.['--border-default'];
    const refBorderStrong = currentTheme.preset_reference?.['--border-strong'];

    // Calculate saturation factor: slider controls percentage of preset's original saturation
    // saturation=0   → factor=0   (neutral gray, no tint)
    // saturation=100 → factor=1.0 (preset's original saturation)
    const satFactor = satValue / 100;

    // Calculate contrast factor: adjusts lightness differences
    // contrast=0  → no change
    // contrast=+50 → stronger differences (darker darker, lighter lighter)
    // contrast=-50 → weaker differences (everything closer to middle)
    const contrastFactor = contrastValue / 100;

    // Helper function to apply contrast adjustment to lightness
    const adjustLightness = (presetL) => {
        if (!presetL) return 50;
        // Shift lightness away from or toward middle (50)
        const adjusted = presetL + (presetL - 50) * contrastFactor;
        // Clamp to valid range 0-100
        return Math.max(0, Math.min(100, adjusted));
    };

    // Generate colors by scaling saturation proportionally from preset_reference
    // Apply contrast adjustment to lightness values
    const colors = {
        '--bg-page':   { h, s: (refBgPage?.s ?? 28) * satFactor, l: adjustLightness(refBgPage?.l ?? 7) },
        '--bg-card':   { h, s: (refBgCard?.s ?? 26) * satFactor, l: adjustLightness(refBgCard?.l ?? 14) },
        '--bg-subtle': { h, s: (refBgSubtle?.s ?? 27) * satFactor, l: adjustLightness(refBgSubtle?.l ?? 20) },
        '--text-primary':   { h, s: (refTextPrimary?.s ?? 59) * satFactor, l: adjustLightness(refTextPrimary?.l ?? 93) },
        '--text-secondary': { h, s: (refTextSecondary?.s ?? 23) * satFactor, l: adjustLightness(refTextSecondary?.l ?? 68) },
        '--text-tertiary':  { h, s: (refTextTertiary?.s ?? 16) * satFactor, l: adjustLightness(refTextTertiary?.l ?? 43) },
        '--border-default': { h, s: (refBorderDefault?.s ?? 29) * satFactor, l: adjustLightness(refBorderDefault?.l ?? 24) },
        '--border-strong':  { h, s: (refBorderStrong?.s ?? 28) * satFactor, l: adjustLightness(refBorderStrong?.l ?? 32) },
    };

    // Update currentTheme with HSL values (ONLY the world colors, keep accent colors like --color-primary intact)
    if (!currentTheme.custom_colors) currentTheme.custom_colors = {};
    Object.entries(colors).forEach(([varName, hsl]) => {
        currentTheme.custom_colors[varName] = cloneHSL(hsl);
    });

    // Apply to DOM immediately for live preview (convert HSL to HEX)
    applyThemeToDOM(currentTheme.custom_colors, currentTheme.mode);

    // Update individual color pickers to reflect derived values (HSL → HEX)
    const pickerMap = {
        'bg-page': '--bg-page',
        'bg-card': '--bg-card',
        'bg-subtle': '--bg-subtle',
        'text-primary': '--text-primary',
        'text-secondary': '--text-secondary',
        'text-tertiary': '--text-tertiary',
        'border-default': '--border-default',
        'border-strong': '--border-strong',
    };

    Object.entries(pickerMap).forEach(([id, varName]) => {
        const el = document.getElementById(id);
        const hsl = colors[varName];
        if (el && hsl) {
            el.value = hslToHex(hsl);
        }
    });
}

export function resetCustomColors() {
    // Use default preset colors for the current mode (mode-aware)
    const defaults = getPresetColors('default', currentTheme.mode);
    currentTheme.custom_colors = { ...defaults };
    applyThemeToDOM(defaults, currentTheme.mode);

    // Refresh all pickers
    const pickerMap = {
        'color-primary': '--color-primary',
        'color-primary-hover': '--color-primary-hover',
        'color-success': '--color-success',
        'color-warning': '--color-warning',
        'color-danger': '--color-danger',
        'color-neutral': '--color-neutral',
        'border-accent': '--border-accent',
        'bg-page': '--bg-page',
        'bg-card': '--bg-card',
        'bg-subtle': '--bg-subtle',
        'text-primary': '--text-primary',
        'text-secondary': '--text-secondary',
        'text-tertiary': '--text-tertiary',
        'border-default': '--border-default',
        'border-strong': '--border-strong',
    };
    Object.entries(pickerMap).forEach(([id, varName]) => {
        const el = document.getElementById(id);
        if (el && defaults[varName]) el.value = defaults[varName];
    });

    // Reset world pickers to mode-appropriate bg-page
    const bgPage = defaults['--bg-page'] || (currentTheme.mode === 'dark' ? '#0D0F17' : '#f8fafc');
    const { s: naturalSat } = hexToHSL(bgPage);
    const worldEl = document.getElementById('world-color');
    if (worldEl) worldEl.value = bgPage;
    const satEl = document.getElementById('world-saturation');
    if (satEl) {
        satEl.value = Math.round(naturalSat);
        const satLabel = document.getElementById('world-sat-val');
        if (satLabel) satLabel.textContent = Math.round(naturalSat) + '%';
    }
    const contrastEl = document.getElementById('world-contrast');
    if (contrastEl) {
        contrastEl.value = 0;
        const contrastLabel = document.getElementById('world-contrast-val');
        if (contrastLabel) contrastLabel.textContent = '0%';
    }
    currentTheme.world_color = bgPage;
    currentTheme.world_saturation = Math.round(naturalSat);
    currentTheme.world_contrast = 0;
}

// Theme beim Start anwenden
export async function initTheme() {
    try {
        const response = await fetch('/api/theme');
        const loadedTheme = await response.json();

        // Migrate theme format (HEX → HSL if needed)
        currentTheme = migrateThemeFormat(loadedTheme);

        // Merge preset colors if using a preset
        const colors = currentTheme.preset && currentTheme.preset !== 'custom'
            ? { ...getPresetColors(currentTheme.preset, currentTheme.mode), ...(currentTheme.custom_colors || {}) }
            : (currentTheme.custom_colors || {});

        applyThemeToDOM(colors, currentTheme.mode);
    } catch (e) {
        // Fallback to default theme if loading fails
        console.warn('Theme init failed, using defaults:', e);
    }
}
