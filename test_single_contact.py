#!/usr/bin/env python3
"""
Test Script - Sendet einen einzelnen Testkontakt an Brevo
Um zu prüfen ob FIRSTNAME/LASTNAME korrekt als VORNAME/NACHNAME ankommen
"""

import requests
import json

# API Konfiguration
import os
API_KEY = os.getenv("BREVO_API_KEY", "YOUR_BREVO_API_KEY_HERE")
API_URL = "https://api.brevo.com/v3/contacts"

# Test-Kontakt
test_contact = {
    'email': 'test-mapping@example.com',
    'attributes': {
        'VORNAME': 'Max',
        'NACHNAME': 'Mustermann',
        'UNTERNEHMEN': 'Test GmbH',
        'WEBSITE': 'https://example.com'
    },
    'listIds': [15],
    'updateEnabled': True,
    'emailBlacklisted': False,
    'smsBlacklisted': False
}

print("\n" + "="*70)
print("BREVO TEST - EINZELNER KONTAKT MIT VORNAME/NACHNAME")
print("="*70 + "\n")

print("Sende Test-Kontakt an Brevo API...\n")
print("Request Payload:")
print(json.dumps(test_contact, ensure_ascii=False, indent=2))
print("\n" + "-"*70 + "\n")

headers = {
    'accept': 'application/json',
    'api-key': API_KEY,
    'content-type': 'application/json'
}

try:
    response = requests.post(API_URL, headers=headers, json=test_contact)

    print(f"Response Status Code: {response.status_code}")
    print(f"Response Body:")

    try:
        response_json = response.json()
        print(json.dumps(response_json, ensure_ascii=False, indent=2))
    except:
        print(response.text)

    if response.status_code in [201, 204]:
        print("\n" + "="*70)
        print("✓ ERFOLG!")
        print("="*70)
        print("\nBitte prüfen Sie in Brevo:")
        print("1. Gehen Sie zu: https://app.brevo.com/contact/list")
        print("2. Suchen Sie nach: test-mapping@example.com")
        print("3. Klicken Sie auf den Kontakt")
        print("4. Überprüfen Sie ob VORNAME und NACHNAME gefüllt sind")
        print("\nWenn VORNAME und NACHNAME gefüllt sind, funktioniert das Mapping!")
        print("="*70 + "\n")
    else:
        print("\n" + "="*70)
        print("✗ FEHLER!")
        print("="*70)
        print(f"\nDie API hat einen Fehler zurückgegeben.")
        print("Bitte prüfen Sie die Fehlermeldung oben.")
        print("="*70 + "\n")

except Exception as e:
    print(f"\n✗ Exception: {str(e)}\n")
