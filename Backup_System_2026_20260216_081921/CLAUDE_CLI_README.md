# CLAUDE_CLI_README.md
**AI Context Documentation for Brevo Campaign Dashboard**

> **Purpose:** This document provides AI assistants with a quick overview of the codebase structure, conventions, and key files. It is NOT user documentation.

---

## 1. Project Overview

**What it does:**
Email campaign management dashboard for monitoring and controlling Brevo email automation campaigns. Features real-time status tracking, manual controls, scheduler management, and theme customization.

**Tech Stack:**
- **Backend:** Flask (Python)
- **Frontend:** Vanilla JavaScript (ES6 modules), no frameworks
- **Styling:** Custom CSS with ITCSS architecture
- **Templating:** Jinja2
- **Design System:** 8pt baseline grid with 4px sub-grid

---

## 2. Folder Structure

```
Localhost_UI/
├── static/
│   ├── css/
│   │   ├── main.css                    # Main CSS entry point (imports all others)
│   │   ├── tokens/
│   │   │   └── variables.css           # Design tokens (colors, spacing, typography)
│   │   ├── base/
│   │   │   ├── reset.css               # CSS reset/normalize
│   │   │   └── typography.css          # Base typography styles
│   │   ├── components/
│   │   │   ├── header.css              # Page header
│   │   │   ├── stats.css               # Statistics cards
│   │   │   ├── campaigns.css           # Campaign cards & lists
│   │   │   ├── modals.css              # Modal dialogs
│   │   │   ├── forms.css               # Form inputs
│   │   │   ├── buttons.css             # Button styles
│   │   │   └── grid-debug.css          # Grid visualization tool
│   │   ├── utilities/
│   │   │   └── helpers.css             # Utility classes
│   │   └── pages/
│   │       └── campaign_detail.css     # Campaign detail page styles
│   │
│   ├── js/
│   │   ├── main.js                     # ES6 module orchestrator (index.html)
│   │   ├── modules/
│   │   │   ├── state.js                # Global state management
│   │   │   ├── api.js                  # API communication
│   │   │   ├── stats.js                # Statistics display
│   │   │   ├── campaigns.js            # Campaign rendering
│   │   │   ├── search.js               # Search functionality
│   │   │   ├── timers.js               # Countdown timers
│   │   │   ├── controls.js             # Campaign controls (pause/resume/start)
│   │   │   ├── scheduler.js            # Scheduler warnings
│   │   │   ├── ui.js                   # UI helpers (toggle, refresh)
│   │   │   ├── theme.js                # Theme management
│   │   │   ├── tooltips.js             # Tooltip system
│   │   │   └── config.js               # Settings modal
│   │   ├── tools/
│   │   │   ├── gridDebug.js            # Grid overlay visualizer (IIFE)
│   │   │   └── boundingBox.js          # Grid snap helper
│   │   └── pages/
│   │       └── campaign_detail.js      # Campaign detail page logic
│   │
│   └── auto_grid_snap.js               # Production grid snap system
│
├── templates/
│   ├── index.html                      # Main dashboard (90 lines - highly modular)
│   ├── campaign_detail.html            # Campaign detail page (41 lines)
│   └── partials/
│       ├── _svg_icons.html             # SVG icon sprite (16 icons)
│       ├── _grid_debug.html            # Grid debug UI
│       ├── _header.html                # Page header
│       ├── _scheduler_warning.html     # Scheduler warning banner
│       ├── _stats_dashboard.html       # Statistics cards
│       ├── _modal_settings.html        # Settings modal
│       └── _modal_theme.html           # Theme customization modal
│
├── grid-tools/                         # Archived debug files (16 files)
└── CLAUDE_CLI_README.md                # This file
```

---

## 3. CSS Architecture (ITCSS)

**Layer Order (imported in main.css):**
1. **Tokens** (`tokens/variables.css`) - Design tokens, CSS variables
2. **Base** (`base/*.css`) - Resets, typography, element defaults
3. **Components** (`components/*.css`) - UI components
4. **Utilities** (`utilities/*.css`) - Helper classes
5. **Pages** (`pages/*.css`) - Page-specific styles

### 8pt Baseline Grid System

- **Base unit:** 8px (--baseline CSS variable)
- **Sub-grid:** 4px for fine details
- **Spacing scale:** Multiples of 4px (--space-1 through --space-24)
- **Purpose:** Maintains vertical rhythm across all content
- **Tools:**
  - `gridDebug.js` - Visual overlay with 5 modes (4/8/16/24/32px)
  - `boundingBox.js` - Snaps expanded cards to 8px boundaries
  - `auto_grid_snap.js` - Production grid alignment system

**Key CSS Classes:**
- `.grid-snap-4` - Force height to 4px multiple
- `.grid-snap-8` - Force height to 8px multiple
- Snap-check outlines: `.grid-snap-ok` (green), `.grid-snap-warn` (orange), `.grid-snap-err` (red)

---

## 4. JavaScript Module System

### Module Types

**ES6 Modules (type="module"):**
- All files in `static/js/modules/` and `static/js/pages/`
- Use `import/export` syntax
- Loaded via `main.js` orchestrator

**IIFE (Immediately Invoked Function Expression):**
- `gridDebug.js` - Self-contained, exposes functions to window object
- `auto_grid_snap.js` - Production grid system

### Module Responsibilities

| Module | Purpose | Exports |
|--------|---------|---------|
| **state.js** | Global state variables | `updateInterval`, `currentCampaigns`, `expandedCampaigns`, etc. |
| **api.js** | Fetch campaigns from `/api/campaigns` | `loadCampaigns()` |
| **stats.js** | Animated stat counters | `updateStats()`, `animateValue()` |
| **campaigns.js** | Render campaign cards by status | `updateCampaignsList()`, `renderCampaigns()` |
| **search.js** | Filter campaigns by name | `handleSearch()`, `clearSearch()` |
| **timers.js** | Countdown timers (next email) | `updateCountdownTimers()`, `formatSeconds()` |
| **controls.js** | Pause/resume/start/blacklist | `toggleCampaign()`, `startCampaign()` |
| **scheduler.js** | Scheduler warning logic | `checkSchedulerWarning()` |
| **ui.js** | Card toggle, auto-refresh | `toggleCampaignCard()`, `startAutoRefresh()` |
| **theme.js** | Theme presets (5 themes + custom) | `setThemeMode()`, `selectPreset()`, `saveTheme()` |
| **tooltips.js** | 3-second delay tooltip system | `initTooltips()`, `showTooltip()` |
| **config.js** | Settings modal management | `openSettings()`, `loadConfig()`, `saveConfig()` |
| **boundingBox.js** | Snap cards to 8px grid | `snapCardToBoundingBox()` |

### Main.js Initialization Order

```javascript
1. Theme.initTheme()              // Prevent flash
2. Wait for DOMContentLoaded
3. Tooltips.initTooltips()        // Setup tooltip observers
4. Config.setupModalKeyHandlers() // ESC key handling
5. API.loadCampaigns()            // Initial data load
6. Campaigns.updateCampaignsList()
7. Stats.updateStats()
8. Timers.startTimerUpdates()
9. Scheduler.checkSchedulerWarning()
10. UI.startAutoRefresh()         // 5-second polling
11. Config.loadSchedulerStatus()
```

**Important:** Functions exposed to `window` object for inline onclick handlers (e.g., `window.toggleCampaign`, `window.openSettings`)

---

## 5. Campaign Status Flow

```
not_started → [Start] → active ⇄ [Toggle] ⇄ paused (manual)
                        ↓
                   auto_paused (email reply, bounce)
                        ↓
                   blacklisted (manual action)
```

**Status Rendering:**
- Campaigns grouped by status in 5 sections
- Order: not_started → auto_paused → active → manual_paused → blacklisted
- Each section has distinct styling (colors, icons)

---

## 6. Grid Debug Tool

**Activation:** Click "Grid" button in header (index.html only)

**Features:**
- **5 Grid Modes:** 4px (purple), 8px (red), 16px (blue), 24px (green), 32px (amber)
- **Scroll-Anchored:** Grid lines locked to document origin, not viewport
- **Column Overlay:** 12-column layout visualization
- **Snap-Check:** Scans elements, adds outlines:
  - Green: 0px delta (perfect)
  - Orange: 1-3px delta (warning)
  - Red: 4+px delta (error)
- **Stats:** Live count of aligned/misaligned elements

**How It Works:**
```javascript
// gridDebug.js exposes these to window:
toggleGridDebug()   // On/off
setGridMode(px)     // Change grid size
toggleSnapCheck()   // Enable element scanning
```

**Bounding Box Strategy:**
- After card expand/collapse animation (280ms), measures wrapper height
- Adds padding-bottom to snap to nearest 8px boundary (0-7px correction)
- Preserves vertical rhythm for content below expanded cards

---

## 7. Theme System

**Modes:**
- `auto` - Follows system preference (@media prefers-color-scheme)
- `light` - Force light mode
- `dark` - Force dark mode (#09090B background, WCAG 2.1 compliant)

**Presets (5):**
1. **Default** - Blue primary (#2563eb / #60a5fa)
2. **Ocean** - Cyan/teal tones
3. **Forest** - Green/lime tones
4. **Sunset** - Orange/red warm tones
5. **Purple** - Purple/violet tones
6. **Custom** - User-defined 8 color variables

**Theme Storage:**
- Saved to backend via `/api/theme/update` POST
- Retrieved via `/api/theme` GET
- Injected in `<head>` via Jinja2 template
- Applied client-side via `theme.js`

---

## 8. API Endpoints (Backend Reference)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/campaigns` | GET | Fetch all campaigns + stats |
| `/api/campaign/<id>/toggle` | POST | Pause/resume campaign |
| `/api/campaign/<id>/start` | POST | Start not_started campaign |
| `/api/campaign/<id>/blacklist` | POST | Toggle blacklist status |
| `/api/campaign/<id>/pause-reason` | POST | Update pause reason text |
| `/api/scheduler/start` | POST | Start APScheduler |
| `/api/scheduler/stop` | POST | Stop APScheduler |
| `/api/scheduler/status` | GET | Get scheduler status + jobs |
| `/api/config` | GET | Get configuration |
| `/api/config/update` | POST | Update config + restart scheduler |
| `/api/theme` | GET | Get current theme |
| `/api/theme/update` | POST | Save theme preferences |
| `/api/actions/check-responses` | POST | Manual email response check |
| `/api/actions/send-emails` | POST | Manual email send trigger |

---

## 9. Common Modification Patterns

### Adding a New CSS Component
1. Create `static/css/components/my-component.css`
2. Add `@import 'components/my-component.css';` to `main.css`
3. Use BEM naming convention (e.g., `.my-component__element--modifier`)

### Adding a New JavaScript Module
1. Create `static/js/modules/my-module.js`
2. Export functions: `export function myFunction() { ... }`
3. Import in `main.js`: `import * as MyModule from './modules/my-module.js';`
4. Expose to window if needed for onclick: `window.myFunction = MyModule.myFunction;`

### Adding a New Jinja2 Partial
1. Create `templates/partials/_my-partial.html`
2. Include in template: `{% include "partials/_my-partial.html" %}`
3. Prefix with underscore by convention

### Modifying Campaign Card Rendering
- Edit `static/js/modules/campaigns.js` → `renderCampaigns()` function
- Campaign cards use massive template literals (lines 436-618)
- Status classes: `.not-started`, `.active`, `.paused-manual`, `.paused-auto`, `.blacklisted`

### Adjusting Grid System
- **Spacing:** Edit `static/css/tokens/variables.css` → `--space-*` variables
- **Base unit:** Change `--baseline: 8px;` (affects all grid calculations)
- **Debug colors:** Edit `gridDebug.js` → `MODE_CFG` object

---

## 10. Development Workflow

### Making CSS Changes
1. Identify component: `static/css/components/[name].css`
2. Use CSS variables from `tokens/variables.css`
3. Follow 8pt grid (heights/margins in multiples of 8px or 4px)
4. Test with Grid Debug tool (snap-check should be green)

### Making JavaScript Changes
1. Identify module: `static/js/modules/[name].js`
2. Maintain existing export structure
3. If adding global functions, expose via `main.js` → `window.functionName`
4. Preserve all German comments and labels

### Testing Checklist
- [ ] Auto-refresh works (5 seconds)
- [ ] Campaign toggle (expand/collapse) works
- [ ] Countdown timers update every second
- [ ] Search filters campaigns correctly
- [ ] Theme switching works (light/dark/auto)
- [ ] Settings modal saves config
- [ ] Grid debug visualizes correctly
- [ ] All tooltips appear after 3-second hover
- [ ] No console errors
- [ ] Responsive layout (mobile/tablet/desktop)

---

## 11. File Size Reference

**Before Refactoring:**
- `index.html`: 2,603 lines (inline CSS/JS)
- `campaign_detail.html`: 629 lines (inline CSS/JS)
- `style.css`: 2,226 lines (monolithic)

**After Refactoring:**
- `index.html`: 90 lines (93% reduction)
- `campaign_detail.html`: 41 lines (93% reduction)
- CSS split into 12 modular files
- JavaScript split into 15 modules + 1 page-specific file

**Total LOC:**
- CSS: ~2,300 lines (across 12 files)
- JavaScript: ~2,500 lines (across 16 files)
- HTML templates: ~700 lines (2 pages + 7 partials)

---

## 12. Key Conventions

- **Language:** UI is German (`de-DE`), code comments mix German/English
- **No External Dependencies:** Pure vanilla JavaScript, no jQuery/React/Vue
- **Accessibility:** ARIA labels, semantic HTML, keyboard navigation
- **Browser Support:** Modern evergreen browsers (ES6+ required)
- **Git:** Backups created in `backup/` before major changes
- **Naming:**
  - CSS: kebab-case (`.campaign-card`)
  - JavaScript: camelCase (`toggleCampaign`)
  - Files: kebab-case (`campaign-detail.css`)
  - Partials: prefix with underscore (`_header.html`)

---

## 13. Known Patterns

**Tooltip System:**
- 3-second hover delay before showing
- Pauses auto-refresh while visible
- MutationObserver watches for dynamic content
- Custom positioning (viewport-aware)

**Auto-Refresh:**
- 5-second polling interval
- Pauses when input focused or tooltip visible
- Stops when tab hidden (performance)
- Preserves expanded campaign state across refreshes

**Countdown Timers:**
- Backend provides authoritative time_remaining_seconds
- Frontend decrements locally every second
- Overwritten by backend every 5 seconds (prevents drift)
- Frozen display when paused or scheduler stopped

**Campaign Card State:**
- `expandedCampaigns` Set tracks open cards
- State preserved across data refreshes
- Bounding box snap triggers after 280ms animation
- Grid overlay updates after snap

---

## 14. Troubleshooting

**Grid lines not aligned?**
- Check `gridOriginY` calculation in `gridDebug.js` (header top edge)
- Verify `--baseline: 8px;` in `variables.css`
- Use snap-check to identify misaligned elements

**Timers not updating?**
- Check scheduler status via `/api/scheduler/status`
- Verify `timerInterval` is set in `timers.js`
- Backend must provide `time_remaining_seconds`

**Theme not persisting?**
- Check `/api/theme/update` POST response
- Verify theme data in backend storage
- Ensure `theme_config` passed to Jinja2 template

**Module import errors?**
- Verify `type="module"` in script tag
- Check file paths (case-sensitive)
- Ensure all exports match imports in `main.js`

---

## 15. Future Considerations

**Potential Enhancements:**
- Add TypeScript type definitions
- Implement service worker for offline support
- Add unit tests (Jest/Vitest)
- Build step for CSS/JS minification
- Internationalization (i18n) for multi-language support
- WebSocket for real-time updates (replace polling)

**Constraints:**
- Must maintain vanilla JS (no frameworks)
- Must preserve 8pt grid system
- Must keep German UI labels
- Backend remains Flask (no major rewrites)

---

**Last Updated:** 2026-02-12
**Refactoring Completed By:** Claude Sonnet 4.5 (claude-code CLI)
**Project State:** Production-ready, fully modular architecture
