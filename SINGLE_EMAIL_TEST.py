#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SINGLE EMAIL TEST - Einfacher Test für Brevo E-Mail-Versand
"""

import csv
import json
import os
from pathlib import Path
from typing import List, Tuple, Optional

# Versuche Brevo SDK zu laden
try:
    import brevo
    from brevo.rest import ApiException
    BREVO_SDK_AVAILABLE = True
except ImportError:
    BREVO_SDK_AVAILABLE = False
    import requests

# Versuche .env zu laden
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# -------------------------------------------------
# KONFIGURATION
# -------------------------------------------------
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

# CSV-Datei
CSV_FILE = "/home/henry/Vault/BREVO/API_DATA/email_campaign_1.csv"


# -------------------------------------------------
# SIMPLE BREVO EMAIL SENDER
# -------------------------------------------------
class SimpleBrevoEmailSender:
    """Einfacher E-Mail-Sender für Tests."""

    def __init__(self, config: dict):
        self.config = config
        self.api_instance = None
        if BREVO_SDK_AVAILABLE:
            self._initialize_sdk()

    def _initialize_sdk(self) -> None:
        """Initialisiert das Brevo-SDK."""
        try:
            configuration = brevo.Configuration()
            configuration.api_key["api-key"] = self.config["BREVO_API_KEY"]
            self.api_instance = brevo.TransactionalEmailsApi(
                brevo.ApiClient(configuration)
            )
            print("✅ Brevo SDK erfolgreich initialisiert")
        except Exception as exc:
            print(f"❌ SDK-Initialisierung fehlgeschlagen: {exc}")

    def send_email(
        self, recipient: str, subject: str, content: str
    ) -> Tuple[bool, Optional[str]]:
        """Versendet E-Mail über SDK oder HTTP."""
        if self.api_instance and BREVO_SDK_AVAILABLE:
            return self._send_via_sdk(recipient, subject, content)
        return self._send_via_http(recipient, subject, content)

    def _send_via_sdk(
        self, recipient: str, subject: str, content: str
    ) -> Tuple[bool, Optional[str]]:
        """Versendet E-Mail über das SDK."""
        try:
            mail = brevo.SendSmtpEmail(
                to=[{"email": recipient}],
                subject=subject,
                text_content=content,
                sender={
                    "name": self.config["SENDER_NAME"],
                    "email": self.config["SENDER_EMAIL"],
                },
            )
            response = self.api_instance.send_transac_email(mail)
            message_id = getattr(response, "message_id", "unknown")
            print(f"✅ E-Mail an {recipient} gesendet (ID={message_id})")
            return True, message_id
        except Exception as exc:
            print(f"❌ SDK-Fehler: {exc}")
            print("Versuche HTTP-Fallback...")
            return self._send_via_http(recipient, subject, content)

    def _send_via_http(
        self, recipient: str, subject: str, content: str
    ) -> Tuple[bool, Optional[str]]:
        """Versendet E-Mail über HTTP-REST-API."""
        headers = {
            "accept": "application/json",
            "api-key": self.config["BREVO_API_KEY"],
            "content-type": "application/json",
        }
        payload = {
            "sender": {
                "name": self.config["SENDER_NAME"],
                "email": self.config["SENDER_EMAIL"],
            },
            "to": [{"email": recipient}],
            "subject": subject,
            "textContent": content,
        }
        try:
            resp = requests.post(
                self.config["BREVO_API_URL"],
                headers=headers,
                json=payload,
                timeout=30,
            )
            if resp.status_code == 201:
                message_id = resp.json().get("messageId", "unknown")
                print(f"✅ E-Mail an {recipient} via HTTP gesendet (ID={message_id})")
                return True, message_id
            print(f"❌ HTTP-Fehler {resp.status_code}: {resp.text}")
            return False, None
        except Exception as exc:
            print(f"❌ Netzwerk-/HTTP-Fehler: {exc}")
            return False, None


# -------------------------------------------------
# CSV LADEN
# -------------------------------------------------
def load_csv_data(csv_file: str) -> List[List[str]]:
    """Lädt die CSV-Datei und gibt die Zeilen zurück."""
    csv_data = []
    try:
        path = Path(csv_file)
        if not path.is_file():
            print(f"❌ CSV-Datei nicht gefunden: {csv_file}")
            return csv_data

        with path.open("r", encoding="utf-8") as fh:
            reader = csv.reader(fh)
            first = next(reader, None)

            # Prüfe ob Header vorhanden
            if first and first[0].lower() == "email":
                pass  # Header überspringen
            elif first:
                csv_data.append(first)

            for row in reader:
                if len(row) >= 3:
                    csv_data.append(row)

        print(f"✅ {len(csv_data)} Empfänger aus CSV geladen")
    except Exception as exc:
        print(f"❌ CSV-Ladefehler: {exc}")

    return csv_data


# -------------------------------------------------
# EINFACHES MENÜ
# -------------------------------------------------
def show_menu(csv_data: List[List[str]], email_sender: SimpleBrevoEmailSender) -> None:
    """Zeigt ein einfaches Menü zur E-Mail-Auswahl."""
    while True:
        print("\n" + "=" * 60)
        print("SINGLE EMAIL TEST - Brevo E-Mail-Versand")
        print("=" * 60)
        print("1 - Alle E-Mails anzeigen")
        print("2 - E-Mail auswählen und senden")
        print("3 - Alle E-Mails nacheinander senden")
        print("4 - Beenden")
        print("=" * 60)

        choice = input("Auswahl (1-4): ").strip()

        if choice == "1":
            display_all_emails(csv_data)
        elif choice == "2":
            send_single_email(csv_data, email_sender)
        elif choice == "3":
            send_all_emails(csv_data, email_sender)
        elif choice == "4":
            print("👋 Auf Wiedersehen!")
            break
        else:
            print("❌ Ungültige Auswahl - bitte 1-4 eingeben")


def display_all_emails(csv_data: List[List[str]]) -> None:
    """Zeigt alle E-Mails aus der CSV an."""
    print("\n" + "=" * 60)
    print("ALLE E-MAILS IN DER CSV")
    print("=" * 60)

    if not csv_data:
        print("❌ Keine E-Mails gefunden")
        return

    for idx, row in enumerate(csv_data, 1):
        if len(row) >= 3:
            email_addr, subject, content = row[:3]
            print(f"\n[{idx}] {email_addr}")
            print(f"    Betreff: {subject}")
            print(f"    Inhalt: {content[:50]}..." if len(content) > 50 else f"    Inhalt: {content}")

    print("=" * 60)


def send_single_email(csv_data: List[List[str]], email_sender: SimpleBrevoEmailSender) -> None:
    """Wählt eine E-Mail aus und sendet sie."""
    if not csv_data:
        print("❌ Keine E-Mails verfügbar")
        return

    display_all_emails(csv_data)

    try:
        selection = int(input(f"\nE-Mail auswählen (1-{len(csv_data)}): ").strip())

        if selection < 1 or selection > len(csv_data):
            print("❌ Ungültige Auswahl")
            return

        idx = selection - 1
        email_addr, subject, content = csv_data[idx][:3]

        print(f"\n📧 Sende E-Mail an: {email_addr}")
        print(f"   Betreff: {subject}")
        print(f"   Inhalt: {content}")

        confirm = input("\nWirklich senden? (j/n): ").strip().lower()
        if confirm != 'j':
            print("❌ Abgebrochen")
            return

        success, msg_id = email_sender.send_email(email_addr, subject, content)

        if success:
            print(f"✅ E-Mail erfolgreich gesendet! Message ID: {msg_id}")
        else:
            print("❌ E-Mail-Versand fehlgeschlagen")

    except ValueError:
        print("❌ Ungültige Eingabe")
    except Exception as exc:
        print(f"❌ Fehler: {exc}")


def send_all_emails(csv_data: List[List[str]], email_sender: SimpleBrevoEmailSender) -> None:
    """Sendet alle E-Mails nacheinander."""
    if not csv_data:
        print("❌ Keine E-Mails verfügbar")
        return

    print(f"\n⚠️ Es werden {len(csv_data)} E-Mails gesendet!")
    confirm = input("Fortfahren? (j/n): ").strip().lower()

    if confirm != 'j':
        print("❌ Abgebrochen")
        return

    success_count = 0
    fail_count = 0

    for idx, row in enumerate(csv_data, 1):
        if len(row) >= 3:
            email_addr, subject, content = row[:3]
            print(f"\n[{idx}/{len(csv_data)}] Sende an: {email_addr}")

            success, msg_id = email_sender.send_email(email_addr, subject, content)

            if success:
                success_count += 1
            else:
                fail_count += 1
                print(f"❌ Fehler beim Senden an {email_addr}")

    print("\n" + "=" * 60)
    print(f"✅ Erfolgreich: {success_count}")
    print(f"❌ Fehlgeschlagen: {fail_count}")
    print("=" * 60)


# -------------------------------------------------
# HAUPTFUNKTION
# -------------------------------------------------
def main() -> int:
    """Hauptfunktion des Test-Programms."""
    print("\n" + "=" * 60)
    print("SINGLE EMAIL TEST")
    print("Einfacher Test für Brevo E-Mail-Versand")
    print("=" * 60)

    # Prüfe Konfiguration
    if not CONFIG["BREVO_API_KEY"]:
        print("❌ BREVO_API_KEY nicht konfiguriert!")
        print("Bitte in config.json oder .env setzen")
        return 1

    if not CONFIG["SENDER_EMAIL"]:
        print("❌ SENDER_EMAIL nicht konfiguriert!")
        print("Bitte in config.json oder .env setzen")
        return 1

    print(f"\n📧 Sender: {CONFIG['SENDER_NAME']} <{CONFIG['SENDER_EMAIL']}>")
    print(f"📄 CSV-Datei: {CSV_FILE}")

    # Initialisiere E-Mail-Sender
    email_sender = SimpleBrevoEmailSender(CONFIG)

    # Lade CSV-Daten
    csv_data = load_csv_data(CSV_FILE)

    if not csv_data:
        print("❌ Keine Daten in CSV gefunden!")
        return 1

    # Zeige Menü
    show_menu(csv_data, email_sender)

    return 0


if __name__ == "__main__":
    try:
        exit(main())
    except KeyboardInterrupt:
        print("\n\n⛔ Abbruch durch Benutzer")
        exit(0)
    except Exception as exc:
        print(f"\n❌ Kritischer Fehler: {exc}")
        exit(1)
