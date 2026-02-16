#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Einfacher HTTP-Test für Brevo Sender-E-Mail"""

import json
import os
from pathlib import Path
import requests

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# Lade Config
CONFIG_PATH = Path(__file__).with_name("config.json")
raw_cfg = {}
if CONFIG_PATH.is_file():
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        raw_cfg = json.load(f)

CONFIG = {
    "BREVO_API_KEY": os.getenv("BREVO_API_KEY", raw_cfg.get("BREVO_API_KEY", "")),
    "SENDER_EMAIL": os.getenv("SENDER_EMAIL", raw_cfg.get("SENDER_EMAIL", "")),
    "SENDER_NAME": os.getenv("SENDER_NAME", raw_cfg.get("SENDER_NAME", "")),
}

print("=" * 70)
print("BREVO SENDER-E-MAIL TEST (HTTP)")
print("=" * 70)
print(f"\n📧 Sender-E-Mail: {CONFIG['SENDER_EMAIL']}")
print(f"👤 Sender-Name: {CONFIG['SENDER_NAME']}")

# Test-E-Mail
test_recipient = "Bongo01@gmx.de"
test_subject = "Brevo Sender-Test"
test_content = "Dies ist ein Test der Sender-E-Mail Konfiguration bei Brevo."

print(f"\n🎯 Sende Test-E-Mail an: {test_recipient}")

headers = {
    "accept": "application/json",
    "api-key": CONFIG["BREVO_API_KEY"],
    "content-type": "application/json",
}

payload = {
    "sender": {
        "name": CONFIG["SENDER_NAME"],
        "email": CONFIG["SENDER_EMAIL"],
    },
    "to": [{"email": test_recipient}],
    "subject": test_subject,
    "textContent": test_content,
}

try:
    resp = requests.post(
        "https://api.brevo.com/v3/smtp/email",
        headers=headers,
        json=payload,
        timeout=30,
    )

    print(f"\n📡 HTTP-Status: {resp.status_code}")

    if resp.status_code == 201:
        message_id = resp.json().get("messageId", "unknown")
        print("\n" + "=" * 70)
        print("✅ ERFOLG!")
        print("=" * 70)
        print(f"Message-ID: {message_id}")
        print(f"\n✅ Die E-Mail wurde erfolgreich gesendet!")
        print(f"✅ Die Sender-E-Mail '{CONFIG['SENDER_EMAIL']}' funktioniert!")
    else:
        print("\n" + "=" * 70)
        print("❌ FEHLER!")
        print("=" * 70)
        print(f"\nFehlercode: {resp.status_code}")
        print(f"Antwort von Brevo:\n{json.dumps(resp.json(), indent=2)}")

        error_data = resp.json()
        if "message" in error_data:
            print(f"\n❌ Fehlermeldung: {error_data['message']}")

        print("\n🔍 WAHRSCHEINLICHSTE URSACHE:")
        print(f"→ Die E-Mail-Adresse '{CONFIG['SENDER_EMAIL']}' ist bei Brevo")
        print("  NICHT als verifizierte Sender-Adresse eingerichtet!")
        print("\n📋 LÖSUNG:")
        print("1. Gehe zu: https://app.brevo.com/settings/senders")
        print(f"2. Füge '{CONFIG['SENDER_EMAIL']}' als Sender hinzu")
        print("3. Verifiziere die E-Mail-Adresse (per Link)")
        print("4. Warte auf Bestätigung von Brevo")
        print("5. Versuche es dann erneut")

except requests.exceptions.RequestException as exc:
    print("\n" + "=" * 70)
    print("❌ NETZWERK-FEHLER!")
    print("=" * 70)
    print(f"Fehler: {exc}")
except Exception as exc:
    print("\n" + "=" * 70)
    print("❌ UNERWARTETER FEHLER!")
    print("=" * 70)
    print(f"Fehler: {exc}")

print("\n" + "=" * 70)
