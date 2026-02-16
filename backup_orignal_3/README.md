# Campaign Monitor - Localhost Web-Interface

Dieses Web-Interface zeigt den Status aller E-Mail-Kampagnen in Echtzeit an.

## Schnellstart

```bash
./start.sh
```

Das Script erstellt automatisch eine virtuelle Python-Umgebung, installiert alle Abhängigkeiten und startet den Server.

## Zugriff

Nach dem Start öffne deinen Browser und gehe zu:

```
http://localhost:5001
```

### Login-Daten (Standard)
- **Benutzer:** `admin`
- **Passwort:** `changeme123`

## Eigene Credentials verwenden

```bash
DASHBOARD_USER=mein_user DASHBOARD_PASS=mein_passwort ./start.sh
```

## Port ändern

```bash
PORT=8080 ./start.sh
```

## Features

### Funktional
- **Auto-Refresh**: Daten werden alle 5 Sekunden aktualisiert
- **Echtzeit-Status**: Zeigt aktive und pausierte Kampagnen
- **Fortschrittsbalken**: Visualisierung des Kampagnenfortschritts mit Shimmer-Effekt
- **Statistiken**: Gesamtübersicht über alle Kampagnen mit animierten Werten

### UI/UX (2026 Standards)
- **Modernes Design**: Glassmorphism, Fluid Typography, CSS Grid
- **Dark Mode**: Automatisch via System-Einstellungen (#121212, nicht reines Schwarz)
- **Accessibility**: WCAG 2.2 Level AA konform mit ARIA-Support
- **Responsive**: Optimiert für Mobile, Tablet, Desktop
- **Performance**: Tab Visibility API, optimierte Animationen
- **Reduced Motion**: Respektiert User-Präferenzen für weniger Animationen

## Struktur

```
Localhost_UI/
├── app.py              # Flask Web-Server
├── start.sh            # Start-Script (ausführbar)
├── requirements.txt    # Python-Abhängigkeiten
├── README.md           # Diese Datei
├── CHANGELOG.md        # Detaillierte UI-Änderungen & Design-Entscheidungen
├── templates/
│   └── index.html      # Dashboard HTML (ARIA, Semantic HTML)
└── static/
    └── style.css       # Modernes Dashboard Styling (2026 Standards)
```

## Was ist neu? (Version 2.0)

Das UI wurde komplett modernisiert basierend auf umfassender UI/UX Research 2024-2026:
- **CSS Grid** mit Container Queries
- **Fluid Typography** mit clamp()
- **Glassmorphism** Effekte
- **Proper Dark Mode** (#121212 statt #000)
- **WCAG 2.2 Level AA** Accessibility
- **Design Tokens** System

Siehe [CHANGELOG.md](CHANGELOG.md) für alle Details

## Voraussetzungen

- Python 3.7+
- Vorhandene `campaign_status_*.json` Dateien im übergeordneten Verzeichnis

## Beenden

Drücke `STRG+C` im Terminal, um den Server zu stoppen.
