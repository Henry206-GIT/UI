#!/usr/bin/env python3
"""
Brevo Contact Import Script
Liest alle CSV-Dateien aus einem Ordner und importiert alle Kontakte in Brevo über die API
Mit automatischer Duplikaten-Erkennung über alle CSV-Dateien hinweg
"""

import csv
import requests
import json
import time
import os
import glob
import sys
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
CSV_FOLDER = CONFIG.get('CSV_FOLDER', 'CSV')
LIST_IDS = CONFIG.get('LIST_IDS', [15])
UPDATE_ENABLED = CONFIG.get('UPDATE_ENABLED', True)
DEBUG_MODE = CONFIG.get('DEBUG_MODE', False)
ATTRIBUTE_MAPPING = CONFIG.get('ATTRIBUTE_MAPPING', {
    'FIRSTNAME': 'VORNAME',
    'LASTNAME': 'NACHNAME',
    'COMPANY': 'UNTERNEHMEN'
})

# ============================================================================
# FUNKTIONEN
# ============================================================================

def find_csv_files(folder_path: str) -> List[str]:
    """
    Findet alle CSV-Dateien in einem Ordner

    Args:
        folder_path: Pfad zum CSV-Ordner

    Returns:
        Liste von CSV-Dateipfaden
    """
    if not os.path.exists(folder_path):
        print(f"✗ Fehler: Ordner '{folder_path}' nicht gefunden")
        return []

    csv_pattern = os.path.join(folder_path, "*.csv")
    csv_files = glob.glob(csv_pattern)

    # Sortiere alphabetisch
    csv_files.sort()

    return csv_files


def read_csv_file(file_path: str) -> List[Dict]:
    """
    Liest die CSV-Datei und gibt eine Liste von Kontakten zurück
    
    Args:
        file_path: Pfad zur CSV-Datei
        
    Returns:
        Liste von Kontakt-Dictionaries
    """
    contacts = []
    
    try:
        with open(file_path, 'r', encoding='utf-8') as file:
            csv_reader = csv.DictReader(file)
            
            for row in csv_reader:
                # Leere Zeilen überspringen
                if not any(row.values()):
                    continue
                    
                contacts.append(row)
                
        print(f"✓ {len(contacts)} Kontakte aus CSV gelesen")
        return contacts
        
    except FileNotFoundError:
        print(f"✗ Fehler: Datei '{file_path}' nicht gefunden")
        return []
    except Exception as e:
        print(f"✗ Fehler beim Lesen der CSV: {str(e)}")
        return []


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
                # Attribut-Mapping anwenden (z.B. FIRSTNAME -> VORNAME)
                mapped_key = ATTRIBUTE_MAPPING.get(key, key)
                attributes[mapped_key] = value_str
    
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


def import_contacts_from_folder(csv_folder: str, api_key: str, list_ids: List[int],
                                update_enabled: bool, delay: float = 0.1, debug: bool = False) -> None:
    """
    Hauptfunktion zum Importieren aller Kontakte aus mehreren CSV-Dateien

    Args:
        csv_folder: Pfad zum Ordner mit CSV-Dateien
        api_key: Brevo API Key
        list_ids: Liste von Brevo Listen-IDs
        update_enabled: Ob existierende Kontakte aktualisiert werden sollen
        delay: Verzögerung zwischen API-Aufrufen in Sekunden (Rate Limiting)
    """
    print("\n" + "="*70)
    print("BREVO KONTAKT-IMPORT - MEHRERE CSV-DATEIEN")
    print("="*70 + "\n")

    # Alle CSV-Dateien finden
    csv_files = find_csv_files(csv_folder)

    if not csv_files:
        print("\n✗ Keine CSV-Dateien im Ordner gefunden")
        return

    print(f"✓ {len(csv_files)} CSV-Datei(en) gefunden:\n")
    for i, csv_file in enumerate(csv_files, 1):
        filename = os.path.basename(csv_file)
        print(f"  {i}. {filename}")

    print(f"\n{'='*70}\n")

    # Set für bereits verarbeitete E-Mails (Duplikaten-Tracking)
    processed_emails: Set[str] = set()

    # Statistiken
    total_contacts_read = 0
    total_duplicates = 0
    success_count = 0
    error_count = 0
    errors = []

    # Alle CSV-Dateien verarbeiten
    for csv_index, csv_file in enumerate(csv_files, 1):
        filename = os.path.basename(csv_file)
        print(f"\n[CSV {csv_index}/{len(csv_files)}] Verarbeite: {filename}")
        print("-" * 70)

        # CSV lesen
        contacts = read_csv_file(csv_file)

        if not contacts:
            print("  ⚠ Keine Kontakte in dieser Datei gefunden\n")
            continue

        total_contacts_read += len(contacts)

        # Kontakte dieser CSV importieren
        file_duplicates = 0
        file_imported = 0

        for contact in contacts:
            email = contact.get('EMAIL', '').strip().lower()

            # Keine E-Mail vorhanden
            if not email:
                continue

            # Duplikat prüfen
            if email in processed_emails:
                file_duplicates += 1
                total_duplicates += 1
                continue

            # E-Mail als verarbeitet markieren
            processed_emails.add(email)

            # Kontakt importieren
            print(f"  [{success_count + error_count + 1}] {email}...", end=' ')

            result = create_brevo_contact(contact, api_key, list_ids, update_enabled, debug)

            if result['success']:
                print("✓")
                success_count += 1
                file_imported += 1
            else:
                print(f"✗ {result.get('error', 'Unbekannter Fehler')}")
                error_count += 1
                errors.append({
                    'email': result.get('email', 'N/A'),
                    'error': result.get('error', 'Unbekannter Fehler'),
                    'file': filename
                })

            # Kurze Pause zwischen Requests (Rate Limiting)
            time.sleep(delay)

        # Datei-Statistik
        print(f"\n  → Datei-Statistik: {file_imported} importiert, {file_duplicates} Duplikate übersprungen")

    # Gesamt-Zusammenfassung
    print("\n" + "="*70)
    print("IMPORT ABGESCHLOSSEN - GESAMTSTATISTIK")
    print("="*70)
    print(f"CSV-Dateien verarbeitet: {len(csv_files)}")
    print(f"Kontakte gelesen (gesamt): {total_contacts_read}")
    print(f"Duplikate übersprungen: {total_duplicates}")
    print(f"✓ Erfolgreich importiert: {success_count}")
    print(f"✗ Fehler: {error_count}")

    if errors:
        print("\nFehlerhafte Kontakte:")
        for error in errors[:10]:  # Zeige max. 10 Fehler
            print(f"  - {error['email']} ({error['file']}): {error['error']}")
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

    # Import starten
    import_contacts_from_folder(
        csv_folder=CSV_FOLDER,
        api_key=API_KEY,
        list_ids=LIST_IDS,
        update_enabled=UPDATE_ENABLED,
        delay=CONFIG.get('REQUEST_DELAY', 0.1),
        debug=DEBUG_MODE
    )
