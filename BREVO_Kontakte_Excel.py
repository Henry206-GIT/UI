#!/home/henry/Vault/BREVO_PRODUCTION/venv/bin/python3
"""
Brevo Contact Import Script für Excel-Dateien
Liest Excel-Dateien und importiert alle Kontakte in Brevo über die API
Mit automatischer Duplikaten-Erkennung
Speziell für Stiefelwaschanalgen_Kontakte Liste
"""

import requests
import json
import time
import os
import sys
import pandas as pd
from typing import List, Dict, Set

# ============================================================================
# KONFIGURATION AUS config.json LADEN
# ============================================================================

def load_config(config_file: str = 'config.json') -> Dict:
    """
    Lädt die Konfiguration aus der config.json Datei

    Args:
        config_file: Pfad zur Konfigurationsdatei

    Returns:
        Dictionary mit Konfigurationswerten
    """
    try:
        with open(config_file, 'r', encoding='utf-8') as f:
            config = json.load(f)
        return config
    except FileNotFoundError:
        print(f"\n✗ FEHLER: Konfigurationsdatei '{config_file}' nicht gefunden!")
        print(f"   Bitte erstellen Sie eine config.json im gleichen Verzeichnis.\n")
        sys.exit(1)
    except json.JSONDecodeError as e:
        print(f"\n✗ FEHLER: config.json enthält ungültiges JSON: {e}\n")
        sys.exit(1)

# Konfiguration laden
CONFIG = load_config()

API_KEY = CONFIG.get('BREVO_API_KEY', '')
API_URL = CONFIG.get('CONTACTS_API_URL', 'https://api.brevo.com/v3/contacts')
EXCEL_FILE = CONFIG.get('EXCEL_FILE', '')
LIST_IDS = CONFIG.get('EXCEL_LIST_IDS', [])  # Für Stiefelwaschanalgen_Kontakte
UPDATE_ENABLED = CONFIG.get('UPDATE_ENABLED', True)
DEBUG_MODE = CONFIG.get('DEBUG_MODE', False)
TEST_MODE = CONFIG.get('TEST_MODE', False)  # Nur 10 Kontakte importieren
TEST_LIMIT = CONFIG.get('TEST_LIMIT', 10)  # Anzahl Kontakte im Test-Modus

# ============================================================================
# FUNKTIONEN
# ============================================================================

def read_excel_file(file_path: str, limit: int = None) -> List[Dict]:
    """
    Liest die Excel-Datei und gibt eine Liste von Kontakten zurück

    Args:
        file_path: Pfad zur Excel-Datei
        limit: Maximale Anzahl Kontakte (für Test-Modus)

    Returns:
        Liste von Kontakt-Dictionaries
    """
    try:
        if not os.path.exists(file_path):
            print(f"✗ Fehler: Datei '{file_path}' nicht gefunden")
            return []

        # Excel-Datei lesen
        df = pd.read_excel(file_path)

        # Limit anwenden wenn gesetzt
        if limit:
            df = df.head(limit)

        # In Liste von Dictionaries konvertieren
        contacts = []
        for _, row in df.iterrows():
            contact = {}
            for col in df.columns:
                # NaN-Werte überspringen
                if pd.notna(row[col]):
                    contact[col] = str(row[col]).strip()
            contacts.append(contact)

        print(f"✓ {len(contacts)} Kontakte aus Excel gelesen")
        return contacts

    except FileNotFoundError:
        print(f"✗ Fehler: Datei '{file_path}' nicht gefunden")
        return []
    except Exception as e:
        print(f"✗ Fehler beim Lesen der Excel-Datei: {str(e)}")
        return []


def normalize_phone_number(phone: str) -> str:
    """
    Konvertiert deutsche Telefonnummern in internationales Format

    Args:
        phone: Telefonnummer in verschiedenen Formaten

    Returns:
        Normalisierte Telefonnummer im Format +49...
    """
    if not phone:
        return ""

    # Leerzeichen und Sonderzeichen entfernen
    phone = phone.strip()
    phone = phone.replace(" ", "").replace("-", "").replace("/", "").replace("(", "").replace(")", "")

    # Wenn Nummer mit 0 beginnt (deutsche Nummer), durch +49 ersetzen
    if phone.startswith("0"):
        phone = "+49" + phone[1:]

    # Wenn schon +49 aber kein + am Anfang, + hinzufügen
    elif phone.startswith("49") and not phone.startswith("+"):
        phone = "+" + phone

    # Wenn keine + am Anfang, davon ausgehen, dass es eine deutsche Nummer ist
    elif not phone.startswith("+"):
        phone = "+49" + phone

    return phone


def map_excel_to_brevo(contact_data: Dict) -> Dict:
    """
    Mappt Excel-Spalten auf Brevo-Felder

    Excel-Struktur:
    - Email -> EMAIL
    - Name -> VORNAME + NACHNAME (aufgeteilt)
    - Organisation -> UNTERNEHMEN
    - Telefon -> TELEFONNUMMER
    - Funktion -> JOB_TITLE
    - Kategorie, Projekt Kontext, URL -> NACHRICHT (kombiniert)

    Args:
        contact_data: Dictionary mit Excel-Daten

    Returns:
        Dictionary mit Brevo-kompatiblen Feldern
    """
    brevo_contact = {}

    # Email (Pflichtfeld)
    if 'Email' in contact_data:
        brevo_contact['EMAIL'] = contact_data['Email']

    # Name aufteilen (falls möglich)
    if 'Name' in contact_data:
        name_parts = contact_data['Name'].split(maxsplit=1)
        if len(name_parts) == 2:
            brevo_contact['VORNAME'] = name_parts[0]
            brevo_contact['NACHNAME'] = name_parts[1]
        else:
            brevo_contact['NACHNAME'] = contact_data['Name']

    # Organisation -> UNTERNEHMEN (WICHTIG für Brevo Reiter "Unternehmen")
    if 'Organisation' in contact_data:
        brevo_contact['UNTERNEHMEN'] = contact_data['Organisation']

    # Telefon -> SMS (Text-Feld mit normalisierter Nummer)
    if 'Telefon' in contact_data:
        telefon = contact_data['Telefon'].strip()
        # Normalisiere auf internationales Format (+49...)
        telefon_normalized = normalize_phone_number(telefon)
        if telefon_normalized:
            brevo_contact['SMS'] = telefon_normalized

    # Funktion -> JOB_TITLE
    if 'Funktion' in contact_data:
        brevo_contact['JOB_TITLE'] = contact_data['Funktion']

    # NACHRICHT - Kombiniert aus mehreren Feldern (ohne Telefon, da SMS-Feld)
    nachricht_parts = []

    if 'Kategorie' in contact_data:
        nachricht_parts.append(f"Kategorie: {contact_data['Kategorie']}")

    if 'Projekt Kontext' in contact_data:
        nachricht_parts.append(f"Projekt: {contact_data['Projekt Kontext']}")

    if 'URL' in contact_data:
        nachricht_parts.append(f"Projekt-URL: {contact_data['URL']}")

    if nachricht_parts:
        brevo_contact['NACHRICHT'] = '\n'.join(nachricht_parts)

    return brevo_contact


def create_brevo_contact(contact_data: Dict, api_key: str, list_ids: List[int],
                         update_enabled: bool, debug: bool = False) -> Dict:
    """
    Erstellt einen Kontakt in Brevo über die API
    
    Args:
        contact_data: Dictionary mit Kontaktdaten aus CSV
        api_key: Brevo API Key
        list_ids: Liste von Brevo Listen-IDs
        update_enabled: Ob existierende Kontakte aktualisiert werden sollen
        
    Returns:
        Response Dictionary mit Erfolg/Fehler-Information
    """
    headers = {
        'accept': 'application/json',
        'api-key': api_key,
        'content-type': 'application/json'
    }
    
    # Email ist Pflichtfeld
    email = contact_data.get('EMAIL', '').strip()
    if not email:
        return {'success': False, 'error': 'Keine E-Mail-Adresse vorhanden'}
    
    # Attribute vorbereiten (alle Felder außer EMAIL)
    attributes = {}
    for key, value in contact_data.items():
        if key != 'EMAIL' and value:
            # Handle verschiedene Datentypen
            if isinstance(value, list):
                # Listen in komma-separierten String konvertieren
                value_str = ', '.join(str(v).strip() for v in value if v)
            elif isinstance(value, (int, float)):
                # Zahlen in String konvertieren
                value_str = str(value)
            elif isinstance(value, str):
                # Strings trimmen
                value_str = value.strip()
            else:
                # Andere Typen in String konvertieren
                value_str = str(value).strip()

            # Nur nicht-leere Werte hinzufügen
            if value_str:
                # Key direkt verwenden (Mapping wurde bereits in map_excel_to_brevo gemacht)
                attributes[key] = value_str
    
    # Request Body erstellen
    payload = {
        'email': email,
        'attributes': attributes,
        'listIds': list_ids,
        'updateEnabled': update_enabled,
        'emailBlacklisted': False,
        'smsBlacklisted': False
    }

    # Debug-Ausgabe
    if debug:
        print(f"\n    DEBUG - Sende an Brevo API:")
        print(f"    Email: {email}")
        print(f"    Attributes (nach Mapping): {json.dumps(attributes, ensure_ascii=False, indent=6)}")

    try:
        response = requests.post(API_URL, headers=headers, json=payload)
        
        if response.status_code in [201, 204]:
            return {'success': True, 'email': email}
        else:
            error_msg = response.json().get('message', response.text)
            return {'success': False, 'email': email, 'error': error_msg}
            
    except Exception as e:
        return {'success': False, 'email': email, 'error': str(e)}


def import_contacts_from_excel(excel_file: str, api_key: str, list_ids: List[int],
                               update_enabled: bool, test_mode: bool = False,
                               test_limit: int = 10, delay: float = 0.1,
                               debug: bool = False) -> None:
    """
    Hauptfunktion zum Importieren von Kontakten aus Excel-Datei

    Args:
        excel_file: Pfad zur Excel-Datei
        api_key: Brevo API Key
        list_ids: Liste von Brevo Listen-IDs
        update_enabled: Ob existierende Kontakte aktualisiert werden sollen
        test_mode: Nur eine begrenzte Anzahl Kontakte importieren
        test_limit: Anzahl Kontakte im Test-Modus
        delay: Verzögerung zwischen API-Aufrufen in Sekunden (Rate Limiting)
        debug: Debug-Modus aktivieren
    """
    print("\n" + "="*70)
    print("BREVO KONTAKT-IMPORT - EXCEL DATEI")
    print("Stiefelwaschanalgen_Kontakte Liste")
    print("="*70 + "\n")

    if test_mode:
        print(f"🧪 TEST-MODUS: Nur {test_limit} Kontakte werden importiert\n")

    filename = os.path.basename(excel_file)
    print(f"Datei: {filename}\n")

    # Excel-Datei lesen
    limit = test_limit if test_mode else None
    contacts = read_excel_file(excel_file, limit=limit)

    if not contacts:
        print("\n✗ Keine Kontakte in der Datei gefunden")
        return

    print(f"{'='*70}\n")

    # Set für bereits verarbeitete E-Mails (Duplikaten-Tracking)
    processed_emails: Set[str] = set()

    # Statistiken
    success_count = 0
    error_count = 0
    skipped_count = 0
    errors = []

    # Kontakte verarbeiten
    for i, excel_contact in enumerate(contacts, 1):
        # Excel-Daten zu Brevo-Format mappen
        brevo_contact = map_excel_to_brevo(excel_contact)

        email = brevo_contact.get('EMAIL', '').strip().lower()

        # Keine E-Mail vorhanden
        if not email:
            skipped_count += 1
            continue

        # Duplikat prüfen
        if email in processed_emails:
            skipped_count += 1
            continue

        # E-Mail als verarbeitet markieren
        processed_emails.add(email)

        # Kontakt importieren
        organisation = brevo_contact.get('UNTERNEHMEN', 'N/A')
        print(f"  [{i}] {email} ({organisation})...", end=' ')

        result = create_brevo_contact(brevo_contact, api_key, list_ids, update_enabled, debug)

        if result['success']:
            print("✓")
            success_count += 1
        else:
            print(f"✗ {result.get('error', 'Unbekannter Fehler')}")
            error_count += 1
            errors.append({
                'email': result.get('email', 'N/A'),
                'error': result.get('error', 'Unbekannter Fehler'),
                'organisation': organisation
            })

        # Kurze Pause zwischen Requests (Rate Limiting)
        time.sleep(delay)

    # Zusammenfassung
    print("\n" + "="*70)
    print("IMPORT ABGESCHLOSSEN - STATISTIK")
    print("="*70)
    print(f"Kontakte gelesen: {len(contacts)}")
    print(f"Übersprungen (Duplikate/keine Email): {skipped_count}")
    print(f"✓ Erfolgreich importiert: {success_count}")
    print(f"✗ Fehler: {error_count}")

    if errors:
        print("\nFehlerhafte Kontakte:")
        for error in errors[:10]:  # Zeige max. 10 Fehler
            print(f"  - {error['email']} ({error['organisation']}): {error['error']}")
        if len(errors) > 10:
            print(f"  ... und {len(errors) - 10} weitere Fehler")

    print("="*70 + "\n")


# ============================================================================
# HAUPTPROGRAMM
# ============================================================================

if __name__ == "__main__":
    # Validierung
    if not API_KEY or API_KEY == "IHR_BREVO_API_KEY":
        print("\n✗ FEHLER: Bitte tragen Sie Ihren Brevo API Key in der config.json ein!")
        print("   Setzen Sie 'BREVO_API_KEY' in der config.json auf Ihren echten Key.\n")
        exit(1)

    if not EXCEL_FILE:
        print("\n✗ FEHLER: Bitte setzen Sie 'EXCEL_FILE' in der config.json!")
        print("   Geben Sie den Pfad zur Excel-Datei an.\n")
        exit(1)

    if not LIST_IDS:
        print("\n✗ FEHLER: Bitte setzen Sie 'EXCEL_LIST_IDS' in der config.json!")
        print("   Geben Sie die Listen-ID(s) für Stiefelwaschanalgen_Kontakte an.\n")
        exit(1)

    # Import starten
    import_contacts_from_excel(
        excel_file=EXCEL_FILE,
        api_key=API_KEY,
        list_ids=LIST_IDS,
        update_enabled=UPDATE_ENABLED,
        test_mode=TEST_MODE,
        test_limit=TEST_LIMIT,
        delay=CONFIG.get('REQUEST_DELAY', 0.1),
        debug=DEBUG_MODE
    )
