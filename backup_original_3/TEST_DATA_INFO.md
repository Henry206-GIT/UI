# Test-Daten für Campaign Monitor Dashboard

Dieses Verzeichnis enthält Test-JSON-Dateien, um das Dashboard mit realistischen Daten zu testen.

## Test-Kampagnen Übersicht

| Kampagne | Status | Fortschritt | Details |
|----------|--------|-------------|---------|
| **Campaign 1** | 🟢 AKTIV | 245/375 (65%) | Newsletter Q1 2026 |
| **Campaign 2** | 🔴 PAUSIERT | 120/300 (40%) | **Pausiert durch Antwort** von customer87@company.com |
| **Campaign 3** | 🟢 AKTIV | 25/500 (5%) | Beta Program (gerade gestartet) |
| **Campaign 4** | 🟢 AKTIV | 190/200 (95%) | Special Offer (fast fertig) |
| **Campaign 5** | 🟢 AKTIV | 75/150 (50%) | Community Update |

## Gesamtstatistiken

- **Gesamte Kampagnen:** 5
- **Aktive Kampagnen:** 4
- **Pausierte Kampagnen:** 1
- **E-Mails gesendet:** 655
- **Noch zu senden:** 870

## Dateien

```
campaign_status_1.json - 245 Einträge (65% complete)
campaign_status_2.json - 120 Einträge (40% complete, PAUSED)
campaign_status_3.json -  25 Einträge (5% complete)
campaign_status_4.json - 190 Einträge (95% complete)
campaign_status_5.json -  75 Einträge (50% complete)
```

## Dashboard starten

```bash
./start.sh
```

Dann Browser öffnen: `http://localhost:5001`

**Login:**
- User: `admin`
- Pass: `changeme123` (oder eigenes über Umgebungsvariable)

## Was du sehen wirst

1. **Header** mit modernem SVG Mail-Icon
2. **5 Statistik-Karten** mit professionellen Icons (keine Emojis mehr!)
3. **5 Kampagnen-Cards**:
   - 4 aktive (grünes Activity-Icon)
   - 1 pausierte (rotes Pause-Icon) mit Warnung
4. **Fortschrittsbalken** mit Shimmer-Effekt
5. **Auto-Refresh** alle 5 Sekunden
6. **Glassmorphism-Effekte** auf allen Cards
7. **Responsive Design** für alle Bildschirmgrößen

## Test-Szenarien

### Szenario 1: Verschiedene Fortschrittsstufen
- Kampagne 3: Gerade gestartet (5%)
- Kampagne 5: Mitte (50%)
- Kampagne 1: Fortgeschritten (65%)
- Kampagne 4: Fast fertig (95%)

### Szenario 2: Pausierte Kampagne
- Kampagne 2 zeigt eine **rote Warnung** mit Alert-Icon
- "Pausiert durch Antwort: customer87@company.com"
- Status-Badge zeigt "PAUSIERT" in Rot

### Szenario 3: Unterschiedliche Dateinamen
- newsletter_subscribers_q1_2026.csv
- product_update_customers.csv
- beta_program_signups_2026.csv
- special_offer_subscribers.csv
- community_members_Q1.csv

## Neue Features (vs. alte Version)

### Icons
- ❌ **Alt:** Emojis (📧 🟢 🔴 ✅ ⏳)
- ✅ **Neu:** Professionelle SVG-Icons (Mail, Activity, Pause, Send, Hourglass)

### Design
- **Glassmorphism:** backdrop-filter blur-Effekte
- **Fluid Typography:** Automatische Skalierung mit clamp()
- **Modern Grid:** Container Queries für responsive Komponenten

### Accessibility
- **Semantic HTML:** `<article>`, `<section>`, `<time>`
- **ARIA Support:** role, aria-label, aria-live
- **Focus Styles:** Deutliche Keyboard-Navigation

## Performance

- **Tab Visibility API:** Pausiert Updates bei inaktivem Tab
- **RequestAnimationFrame:** Flüssige Animationen
- **prefers-reduced-motion:** Respektiert User-Präferenzen

## Eigene Test-Daten erstellen

Bearbeite die JSON-Dateien oder erstelle neue:

```bash
cp campaign_status_1.json campaign_status_6.json
# Dann campaign_index und andere Werte anpassen
```

**Wichtig:** Der Dateiname muss dem Pattern `campaign_status_*.json` entsprechen.

## Cleanup

Um die Test-Daten zu löschen:

```bash
rm campaign_status_*.json
```

---

**Version:** 2.0.0
**Erstellt:** 2026-01-27
