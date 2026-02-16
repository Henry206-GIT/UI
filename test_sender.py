#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Schneller Test der Brevo Sender-E-Mail Konfiguration
"""

import json
import os
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

try:
    import brevo
    BREVO_SDK_AVAILABLE = True
except ImportError:
    BREVO_SDK_AVAILABLE = False
    import requests

# Lade Config
CONFIG_PATH = Path(__file__).with_name("config.json")
raw_cfg = {}
if CONFIG_PATH.is_file():
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        raw_cfg = json.load(f)

CONFIG = {
    "BREVO_API_KEY": os.getenv("BREVO_API_KEY", raw_cfg.get("BREVO_API_KEY", "")),
    "BREVO_API_URL": os.getenv("BREVO_API_URL", raw_cfg.get("BREVO_API_URL", "https://api.brevo.com/v3/smtp/email")),
    "SENDER_EMAIL": os.getenv("SENDER_EMAIL", raw_cfg.get("SENDER_EMAIL", "")),
    "SENDER_NAME": os.getenv("SENDER_NAME", raw_cfg.get("SENDER_NAME", "")),
}

print("=" * 70)
print("BREVO SENDER-E-MAIL TEST")
print("=" * 70)
print(f"\n📧 Sender-E-Mail: {CONFIG['SENDER_EMAIL']}")
print(f"👤 Sender-Name: {CONFIG['SENDER_NAME']}")
print(f"🔑 API-Key: {CONFIG['BREVO_API_KEY'][:20]}...")
print(f"🌐 SDK verfügbar: {'Ja' if BREVO_SDK_AVAILABLE else 'Nein (HTTP-Fallback)'}")

# Test-E-Mail an die gleiche Adresse
test_recipient = "Bongo01@gmx.de"  # Aus CSV
test_subject = "Brevo Sender-Test"
test_content = "Dies ist ein Test, ob die Sender-E-Mail korrekt konfiguriert ist."

print(f"\n🎯 Test-E-Mail wird gesendet an: {test_recipient}")
print(f"📨 Betreff: {test_subject}")

if BREVO_SDK_AVAILABLE:
    print("\n🔄 Verwende Brevo SDK...")
    try:
        configuration = brevo.Configuration()
        configuration.api_key["api-key"] = CONFIG["BREVO_API_KEY"]
        api_instance = brevo.TransactionalEmailsApi(brevo.ApiClient(configuration))

        mail = brevo.SendSmtpEmail(
            to=[{"email": test_recipient}],
            subject=test_subject,
            text_content=test_content,
            sender={
                "name": CONFIG["SENDER_NAME"],
                "email": CONFIG["SENDER_EMAIL"],
            },
        )

        response = api_instance.send_transac_email(mail)
        message_id = getattr(response, "message_id", "unknown")

        print("\n" + "=" * 70)
        print("✅ ERFOLG!")
        print("=" * 70)
        print(f"Message-ID: {message_id}")
        print(f"\n✅ Die E-Mail wurde erfolgreich gesendet!")
        print(f"✅ Die Sender-E-Mail '{CONFIG['SENDER_EMAIL']}' ist bei Brevo korrekt konfiguriert.")

    except Exception as exc:
        print("\n" + "=" * 70)
        print("❌ FEHLER!")
        print("=" * 70)
        print(f"Fehler: {exc}")
        print("\n🔍 MÖGLICHE URSACHEN:")
        print("1. Die Sender-E-Mail ist bei Brevo NICHT verifiziert")
        print("2. Die Sender-E-Mail ist bei Brevo NICHT als zugelassene Sender-Adresse eingerichtet")
        print("3. Der API-Key ist ungültig oder hat nicht die richtigen Berechtigungen")
        print("\n📋 LÖSUNG:")
        print("→ Gehe zu https://app.brevo.com/settings/senders")
        print(f"→ Füge '{CONFIG['SENDER_EMAIL']}' als Sender hinzu und verifiziere sie")

else:
    print("\n🔄 Verwende HTTP-Fallback...")
    import requests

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
            CONFIG["BREVO_API_URL"],
            headers=headers,
            json=payload,
            timeout=30,
        )

        if resp.status_code == 201:
            message_id = resp.json().get("messageId", "unknown")
            print("\n" + "=" * 70)
            print("✅ ERFOLG!")
            print("=" * 70)
            print(f"Message-ID: {message_id}")
            print(f"\n✅ Die E-Mail wurde erfolgreich gesendet!")
            print(f"✅ Die Sender-E-Mail '{CONFIG['SENDER_EMAIL']}' ist bei Brevo korrekt konfiguriert.")
        else:
            print("\n" + "=" * 70)
            print("❌ FEHLER!")
            print("=" * 70)
            print(f"HTTP-Status: {resp.status_code}")
            print(f"Antwort: {resp.text}")
            print("\n🔍 MÖGLICHE URSACHEN:")
            print("1. Die Sender-E-Mail ist bei Brevo NICHT verifiziert")
            print("2. Die Sender-E-Mail ist bei Brevo NICHT als zugelassene Sender-Adresse eingerichtet")
            print("3. Der API-Key ist ungültig oder hat nicht die richtigen Berechtigungen")
            print("\n📋 LÖSUNG:")
            print("→ Gehe zu https://app.brevo.com/settings/senders")
            print(f"→ Füge '{CONFIG['SENDER_EMAIL']}' als Sender hinzu und verifiziere sie")

    except Exception as exc:
        print("\n" + "=" * 70)
        print("❌ NETZWERK-FEHLER!")
        print("=" * 70)
        print(f"Fehler: {exc}")

print("\n" + "=" * 70)
