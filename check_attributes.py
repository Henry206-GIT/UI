#!/usr/bin/env python3
"""
Brevo Attribute Checker
Zeigt alle in Brevo vorhandenen Kontakt-Attribute an
"""

import requests
import json

# API Konfiguration
import os
API_KEY = os.getenv("BREVO_API_KEY", "YOUR_BREVO_API_KEY_HERE")
API_URL = "https://api.brevo.com/v3/contacts/attributes"

def check_attributes():
    """
    Ruft alle Brevo Kontakt-Attribute ab und zeigt sie an
    """
    print("\n" + "="*70)
    print("BREVO ATTRIBUTE CHECKER")
    print("="*70 + "\n")

    headers = {
        'accept': 'application/json',
        'api-key': API_KEY
    }

    try:
        response = requests.get(API_URL, headers=headers)

        if response.status_code == 200:
            data = response.json()
            attributes = data.get('attributes', [])

            print(f"✓ {len(attributes)} Attribute gefunden:\n")

            # Nach Kategorie gruppieren
            categories = {}
            for attr in attributes:
                category = attr.get('category', 'normal')
                if category not in categories:
                    categories[category] = []
                categories[category].append(attr)

            # Normale Attribute anzeigen
            if 'normal' in categories:
                print("Standard-Attribute:")
                print("-" * 70)
                for attr in categories['normal']:
                    name = attr.get('name', 'N/A')
                    attr_type = attr.get('type', 'N/A')
                    calculated = attr.get('calculatedValue', '')

                    # Markiere wichtige Attribute
                    marker = "  "
                    if name in ['FIRSTNAME', 'LASTNAME', 'EMAIL']:
                        marker = "✓ "

                    print(f"{marker}{name:<20} (Typ: {attr_type})")
                print()

            # Kategorien-Attribute anzeigen
            for category, attrs in categories.items():
                if category != 'normal':
                    print(f"\nKategorie: {category.upper()}")
                    print("-" * 70)
                    for attr in attrs:
                        name = attr.get('name', 'N/A')
                        attr_type = attr.get('type', 'N/A')
                        print(f"  {name:<20} (Typ: {attr_type})")

            # Prüfe auf wichtige Attribute
            print("\n" + "="*70)
            print("WICHTIGE ATTRIBUTE - STATUS")
            print("="*70)

            required_attrs = ['EMAIL', 'FIRSTNAME', 'LASTNAME']
            optional_attrs = ['COMPANY', 'WEBSITE']

            all_attr_names = [attr.get('name') for attr in attributes]

            for attr_name in required_attrs:
                if attr_name in all_attr_names:
                    print(f"✓ {attr_name:<15} - Vorhanden")
                else:
                    print(f"✗ {attr_name:<15} - FEHLT! Bitte in Brevo anlegen")

            print()
            for attr_name in optional_attrs:
                if attr_name in all_attr_names:
                    print(f"✓ {attr_name:<15} - Vorhanden")
                else:
                    print(f"⚠ {attr_name:<15} - Optional, aber empfohlen")

            print("\n" + "="*70)
            print("\nSo legen Sie fehlende Attribute an:")
            print("1. Gehen Sie zu: https://app.brevo.com/contact/attributes")
            print("2. Klicken Sie auf 'Create an attribute'")
            print("3. Wählen Sie Typ 'Text'")
            print("4. Geben Sie den Namen ein (z.B. FIRSTNAME)")
            print("5. Speichern Sie")
            print("="*70 + "\n")

        else:
            print(f"✗ Fehler: API Statuscode {response.status_code}")
            print(f"   {response.text}")

    except Exception as e:
        print(f"✗ Fehler beim Abrufen der Attribute: {str(e)}")


if __name__ == "__main__":
    if API_KEY == "YOUR_BREVO_API_KEY_HERE":
        print("\n✗ FEHLER: Bitte setzen Sie die Umgebungsvariable BREVO_API_KEY!")
        print("   Export: export BREVO_API_KEY='your-api-key-here'\n")
        exit(1)

    check_attributes()
