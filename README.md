# BREVO Kontakt Import

Automatischer Import von Kontakten aus mehreren CSV-Dateien in Brevo mit Duplikaten-Erkennung.

## Installation

1. Führen Sie das Installations-Script aus:
```bash
./install.sh
```

Oder installieren Sie manuell:
```bash
pip3 install -r requirements.txt
```

## Konfiguration

Bearbeiten Sie die Datei `BREVO_Kontakte.py` und passen Sie folgende Werte an:

```python
API_KEY = "IHR_BREVO_API_KEY"        # Ihr Brevo API Key
CSV_FOLDER = "CSV"                    # Ordner mit CSV-Dateien
LIST_IDS = [15]                       # Brevo Listen-IDs
UPDATE_ENABLED = True                 # Existierende Kontakte aktualisieren
DEBUG_MODE = False                    # Debug-Ausgaben aktivieren
```

## CSV-Format

Die CSV-Dateien müssen folgendes Format haben:

```csv
EMAIL,FIRSTNAME,LASTNAME,COMPANY,WEBSITE
test@example.com,Max,Mustermann,Firma GmbH,https://example.com
```

**Wichtig:** Die Spaltennamen müssen in GROSSBUCHSTABEN sein!

### Automatisches Attribut-Mapping

Das Script mappt automatisch englische CSV-Spaltennamen auf deutsche Brevo-Attribute:

| CSV-Spalte | Brevo-Attribut |
|------------|----------------|
| FIRSTNAME  | VORNAME        |
| LASTNAME   | NACHNAME       |
| COMPANY    | UNTERNEHMEN    |
| WEBSITE    | WEBSITE        |

Sie können also in Ihren CSV-Dateien die englischen Namen verwenden, diese werden automatisch konvertiert!

## Brevo Attribute einrichten

Bevor Sie das Script ausführen, stellen Sie sicher, dass die Attribute in Brevo angelegt sind:

1. Gehen Sie zu [Brevo Contacts](https://app.brevo.com/contact/list)
2. Klicken Sie auf **Settings** → **Contact attributes**
3. Überprüfen Sie, ob folgende Attribute existieren:
   - `VORNAME` (Typ: Text)
   - `NACHNAME` (Typ: Text)
   - `UNTERNEHMEN` (Typ: Text)
   - `WEBSITE` (Typ: Text)

**Tipp:** Führen Sie `python3 check_attributes.py` aus, um zu sehen welche Attribute bereits existieren!

Falls die Attribute nicht existieren, erstellen Sie sie:
- Klicken Sie auf **Create an attribute**
- Wählen Sie den Typ **Text**
- Geben Sie den Namen ein (z.B. `VORNAME`)
- Speichern Sie

## Ausführung

```bash
python3 BREVO_Kontakte.py
```

Das Script wird:
1. Alle `.csv` Dateien im `CSV` Ordner finden
2. Jeden Kontakt importieren
3. Duplikate (gleiche E-Mail) über alle CSV-Dateien hinweg erkennen und überspringen
4. Eine detaillierte Statistik anzeigen

## Debug-Modus

Um zu sehen, welche Attribute tatsächlich an die Brevo API gesendet werden:

1. Setzen Sie in `BREVO_Kontakte.py`:
```python
DEBUG_MODE = True
```

2. Führen Sie das Script aus:
```bash
python3 BREVO_Kontakte.py
```

Die Debug-Ausgabe zeigt für jeden Kontakt:
- E-Mail-Adresse
- Alle gesendeten Attribute (FIRSTNAME, LASTNAME, etc.)

## Fehlerbehebung

### "VORNAME und NACHNAME sind leer in Brevo"

✅ **GELÖST:** Das Script verwendet jetzt automatisches Attribut-Mapping!

CSV-Spalten `FIRSTNAME` und `LASTNAME` werden automatisch auf Brevo-Attribute `VORNAME` und `NACHNAME` gemappt.

**Falls immer noch leer:**

**Lösung 1:** Prüfen Sie, ob die Attribute in Brevo existieren
```bash
python3 check_attributes.py
```

**Lösung 2:** Aktivieren Sie den Debug-Modus und prüfen Sie, ob die Attribute gesendet werden
- Setzen Sie `DEBUG_MODE = True` in `BREVO_Kontakte.py`
- Führen Sie das Script aus und prüfen Sie die Debug-Ausgabe

**Lösung 3:** Prüfen Sie die CSV-Dateien
```bash
head -2 CSV/Darmstadt_Kontaktdaten.csv
```

Die erste Zeile muss die Spaltennamen in GROSSBUCHSTABEN enthalten:
```
EMAIL,FIRSTNAME,LASTNAME,COMPANY,WEBSITE
```

**Lösung 4:** Stellen Sie sicher, dass die Felder in den CSV-Dateien nicht leer sind

**Lösung 5:** Testen Sie mit dem Test-Script
```bash
python3 test_single_contact.py
```
Dann prüfen Sie in Brevo ob der Test-Kontakt `test-mapping@example.com` die Attribute hat

## Beispiel-Ausgabe

```
======================================================================
BREVO KONTAKT-IMPORT - MEHRERE CSV-DATEIEN
======================================================================

✓ 91 CSV-Datei(en) gefunden:

  1. Darmstadt_Kontaktdaten.csv
  2. Frankfurt_Kontaktdaten.csv
  ...

======================================================================

[CSV 1/91] Verarbeite: Darmstadt_Kontaktdaten.csv
----------------------------------------------------------------------
  [1] info@darmstadt.de... ✓
  [2] test@example.com... ✓
  [3] duplicate@example.com... (Duplikat übersprungen)

  → Datei-Statistik: 2 importiert, 1 Duplikate übersprungen

...

======================================================================
IMPORT ABGESCHLOSSEN - GESAMTSTATISTIK
======================================================================
CSV-Dateien verarbeitet: 91
Kontakte gelesen (gesamt): 1250
Duplikate übersprungen: 45
✓ Erfolgreich importiert: 1205
✗ Fehler: 0
======================================================================
```

## API Key erhalten

1. Melden Sie sich bei [Brevo](https://app.brevo.com) an
2. Gehen Sie zu **Settings** → **API Keys**
3. Erstellen Sie einen neuen API Key (v3)
4. Kopieren Sie den Key und fügen Sie ihn in `BREVO_Kontakte.py` ein

## Weitere Hilfe

- [Brevo API Dokumentation](https://developers.brevo.com)
- [Brevo Help Center](https://help.brevo.com)
# UI
