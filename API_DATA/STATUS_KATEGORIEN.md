# E-Mail Kampagnen - Status Kategorien

## Kampagnen-Status

### 🔵 not_started
- **Beschreibung**: Kampagne wurde noch nicht gestartet
- **Verhalten**: Keine E-Mails werden versendet
- **Timer**: Nicht sichtbar
- **Aktion**: "Starten" Button verfügbar
- **Automatik**: Wird automatisch auf `active` gesetzt, wenn Scheduler gestartet wird

### 🟢 active
- **Beschreibung**: Kampagne ist aktiv und versendet E-Mails
- **Verhalten**: E-Mails werden nach Timer-Ablauf automatisch versendet
- **Timer**: Läuft und zählt runter (wenn Scheduler läuft)
- **Aktion**: "Pausieren" Button verfügbar
- **Automatik**: E-Mails werden alle X Tage gesendet (konfigurierbar)

### 🟡 paused (Manuell)
- **Beschreibung**: Kampagne wurde manuell durch User pausiert
- **Erkennung**: `paused_by = "Manual pause by user"`
- **Verhalten**: Keine E-Mails werden versendet
- **Timer**: Angezeigt aber eingefroren (gestrichelter Rand)
- **Aktion**: "Fortsetzen" Button + Eingabefeld für Pausierungsgrund
- **Besonderheit**: User kann optional einen Grund eingeben

### 🔴 paused (Automatisch)
- **Beschreibung**: Kampagne wurde automatisch pausiert (z.B. bei Fehler)
- **Erkennung**: `paused_by` enthält Fehlerursache (z.B. "Versandfehler bei email@example.com")
- **Verhalten**: Keine E-Mails werden versendet
- **Timer**: Angezeigt mit rotem Rahmen
- **Aktion**: "Fortsetzen" Button + "Blacklist" Button
- **Fehlerinfo**: Detaillierte Fehlermeldung in "Pausiert durch:" Zeile
- **Gründe für Auto-Pause**:
  - E-Mail-Versand fehlgeschlagen (Brevo API Fehler)
  - Antwort von Empfänger erhalten (Response-Check)

### ⚫ blacklisted
- **Beschreibung**: Kampagne wurde auf Blacklist gesetzt (permanent pausiert)
- **Erkennung**: `status = "blacklisted"`
- **Verhalten**: Permanent pausiert - keine E-Mails werden versendet
- **Timer**: Zeigt `--:--:--` (schwarzer Rahmen)
- **Aktion**: "Entfernen" Button (entfernt von Blacklist → zurück zu `not_started`)
- **Globale Blacklist**:
  - Beim Blacklisten: **ALLE E-Mails** aus der CSV werden zur **globalen Blacklist** hinzugefügt
  - Beim Versenden: System prüft **vor jedem Versand**, ob E-Mail auf globaler Blacklist steht
  - Bei Blacklist-Match: Kampagne wird **automatisch pausiert** mit Grund "E-Mail auf Blacklist: email@example.com"
  - Beim Entfernen von Blacklist: E-Mails werden von globaler Liste entfernt + Status auf `not_started`
- **Besonderheit**:
  - Kann nur von pausierten Kampagnen (manuell oder auto) zur Blacklist hinzugefügt werden
  - Eigene Sektion (5. Sektion) mit schwarzer Farbe
  - Quasi permanent pausiert - für problematische Kampagnen
- **Verwendung**: Für Kampagnen die dauerhaft nicht mehr verwendet werden sollen oder problematische E-Mails enthalten

## Timer-Zustände

### Timer läuft (Grün pulsierend)
- Timer bei 00:00:00 angekommen
- Kampagne bereit zum Versenden
- Wartet auf nächsten Scheduler-Job
- **Zweiter Timer** wird angezeigt: `→ MM:SS` (Zeit bis zum Job)

### Timer läuft (Normal)
- Zeit bis zum nächsten E-Mail-Versand
- Format: HH:MM:SS
- Zählt runter wenn Scheduler läuft

### Timer eingefroren
- Scheduler ist gestoppt ODER Kampagne pausiert
- Zeigt eingefrorene Zeit an
- Zählt nicht runter

### Timer gestoppt (Rot)
- Nur bei automatisch pausierten Kampagnen
- Roter Rahmen als Fehlerindikator

### Timer Blacklist (Schwarz)
- Zeigt `--:--:--` (keine Zeit)
- Schwarzer Rahmen
- Nur bei blacklisted Kampagnen
- Permanent pausiert - kein Countdown

## Scheduler-Status

### 🟢 Scheduler läuft
- Grüner Badge: "Läuft"
- Timer aller aktiven Kampagnen läuft
- E-Mails werden automatisch versendet
- Jobs laufen im Hintergrund:
  - **E-Mail-Versand-Job**: Alle X Minuten (konfigurierbar)
  - **Response-Check-Job**: Alle X Minuten (konfigurierbar)

### 🔴 Scheduler gestoppt
- Roter Badge: "Gestoppt"
- **Warnung** wird angezeigt wenn aktive Kampagnen vorhanden
- Timer aller Kampagnen eingefroren
- Keine E-Mails werden versendet
- Kampagnen bleiben im `active` Status (nicht automatisch pausiert)

## Dateistruktur

### campaign_status_X.json
Jede Kampagne hat eine eigene Status-Datei mit:
- `campaign_index`: Kampagnen-Nummer
- `status`: not_started | active | paused | blacklisted
- `current_email`: Index der nächsten zu versendenden E-Mail
- `last_sent`: Zeitstempel des letzten Versands (ISO format)
- `emails_sent`: Array aller gesendeten E-Mails
- `paused_by`: Grund/Verursacher der Pausierung (optional)
- `pause_reason`: Detaillierte Fehlermeldung (optional, nur bei Auto-Pause oder Blacklist)

### email_campaign_X.csv
CSV-Datei mit E-Mail-Empfängern:
```csv
email,subject,content
user@example.com,Betreff,Nachricht
```

### global_email_blacklist.json
Globale Blacklist aller gesperrten E-Mail-Adressen:
```json
{
  "emails": [
    "blocked@example.com",
    "spam@example.com"
  ],
  "last_updated": "2026-01-31T21:41:00.000000"
}
```
- **Automatische Verwaltung**: Wird automatisch beim Blacklisten/Entfernen von Kampagnen aktualisiert
- **Globaler Schutz**: Verhindert Versand an gelistete E-Mails über ALLE Kampagnen hinweg
- **Case-insensitive**: E-Mail-Vergleich ignoriert Groß-/Kleinschreibung

## Konfiguration

### runtime_config.json
- `WAIT_DAYS_BEFORE_NEXT`: Tage zwischen E-Mail-Versand (Standard: 3)
- `EMAIL_SEND_INTERVAL_MINUTES`: Job-Interval für E-Mail-Versand (Standard: 60)
- `EMAIL_CHECK_INTERVAL_MINUTES`: Job-Interval für Response-Check (Standard: 5)
- `scheduler_running`: Aktueller Scheduler-Status
- `scheduler_autostart`: Automatischer Start beim Backend-Start

---

**Letzte Aktualisierung**: 2026-01-31
