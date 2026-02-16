#!/usr/bin/env python3
# -*- coding: utf-8 -*-


import csv
import json
import imaplib
import email
import logging
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Tuple
import requests
from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.executors.pool import ThreadPoolExecutor
import email.header


# =============================================================================
# KONFIGURATION
# =============================================================================

CONFIG = {
    # Brevo API Konfiguration
    'BREVO_API_KEY': 'your_brevo_api_key_here',
    'BREVO_API_URL': 'https://api.brevo.com/v3/smtp/email',
    'SENDER_EMAIL': 'your-sender@domain.com',
    'SENDER_NAME': 'Ihr Name',
    
    # IMAP Konfiguration
    'IMAP_SERVER': 'imap.gmail.com',  # Beispiel für Gmail
    'IMAP_PORT': 993,
    'IMAP_EMAIL': 'your-email@gmail.com',
    'IMAP_PASSWORD': 'your_app_password',  # App-spezifisches Passwort für Gmail
    'IMAP_FOLDER': 'INBOX',
    
    # Dateipfade
    'CSV_FILE': 'email_campaign.csv',
    'JSON_STATUS_FILE': 'campaign_status.json',
    
    # Timer-Parameter (GETRENNT!)
    'EMAIL_CHECK_INTERVAL_MINUTES': 5,     # Prüfung auf Antworten alle 5 Min
    'EMAIL_SEND_INTERVAL_MINUTES': 60,     # Prüfung für nächste E-Mail alle 60 Min
    'WAIT_DAYS_BEFORE_NEXT': 3,            # Warten zwischen E-Mails
    
    # Logging
    'LOG_FILE': 'email_automation.log',
    'LOG_LEVEL': logging.INFO
}


# =============================================================================
# LOGGING SETUP
# =============================================================================

def setup_logging():
    """Konfiguriert das Logging-System."""
    logging.basicConfig(
        level=CONFIG['LOG_LEVEL'],
        format='%(asctime)s - %(levelname)s - %(message)s',
        handlers=[
            logging.FileHandler(CONFIG['LOG_FILE'], encoding='utf-8'),
            logging.StreamHandler()
        ]
    )


# =============================================================================
# HAUPTKLASSE
# =============================================================================

class EmailAutomation:
    """Hauptklasse für die E-Mail-Automatisierung mit zwei Timern."""
    
    def __init__(self):
        """Initialisiert die E-Mail-Automatisierung."""
        self.logger = logging.getLogger(__name__)
        self.csv_data = []
        self.status_data = {}
        self.scheduler = None
        
        # Initialisierung
        self._load_csv_data()
        self._load_or_create_status()
    
    def _load_csv_data(self) -> None:
        """Lädt die CSV-Daten mit E-Mail-Kampagnen-Informationen."""
        try:
            csv_path = Path(CONFIG['CSV_FILE'])
            if not csv_path.exists():
                self.logger.error(f"CSV-Datei nicht gefunden: {CONFIG['CSV_FILE']}")
                self._create_sample_csv()
                return
            
            with open(csv_path, 'r', encoding='utf-8') as file:
                reader = csv.reader(file)
                # Header überspringen falls vorhanden
                first_row = next(reader, None)
                if first_row and first_row[0].lower() == 'email':
                    self.logger.info("CSV-Header erkannt und übersprungen")
                else:
                    # Erste Zeile als Daten behandeln
                    if first_row:
                        self.csv_data.append(first_row)
                
                # Restliche Zeilen laden
                for row in reader:
                    if len(row) >= 3:  # Mindestens Email, Betreff, Inhalt
                        self.csv_data.append(row)
            
            self.logger.info(f"CSV-Daten geladen: {len(self.csv_data)} E-Mails")
            
        except Exception as e:
            self.logger.error(f"Fehler beim Laden der CSV-Daten: {e}")
            raise
    
    def _create_sample_csv(self) -> None:
        """Erstellt eine Beispiel-CSV-Datei."""
        sample_data = [
            ['Email', 'Betreff', 'Inhalt'],
            ['test1@example.com', 'Willkommen!', 'Hallo, willkommen in unserem Service!'],
            ['test2@example.com', 'Follow-up', 'Haben Sie Fragen zu unserem Angebot?'],
            ['test3@example.com', 'Reminder', 'Nur noch wenige Tage bis zum Angebotende!'],
        ]
        
        with open(CONFIG['CSV_FILE'], 'w', newline='', encoding='utf-8') as file:
            writer = csv.writer(file)
            writer.writerows(sample_data)
        
        self.logger.info(f"Beispiel-CSV erstellt: {CONFIG['CSV_FILE']}")
    
    def _load_or_create_status(self) -> None:
        """Lädt oder erstellt die JSON-Status-Datei."""
        status_path = Path(CONFIG['JSON_STATUS_FILE'])
        
        if status_path.exists():
            try:
                with open(status_path, 'r', encoding='utf-8') as file:
                    self.status_data = json.load(file)
                self.logger.info("Status-Datei geladen")
            except (json.JSONDecodeError, Exception) as e:
                self.logger.error(f"Fehler beim Laden der Status-Datei: {e}")
                self._create_initial_status()
        else:
            self._create_initial_status()
    
    def _create_initial_status(self) -> None:
        """Erstellt die initiale Status-Struktur."""
        self.status_data = {
            "status": "active",
            "current_email": 0,  # Index der nächsten zu sendenden E-Mail
            "last_sent": None,
            "last_check": None,
            "emails_sent": [],
            "responses_received": []
        }
        self._save_status()
        self.logger.info("Initiale Status-Datei erstellt")
    
    def _save_status(self) -> None:
        """Speichert die aktuelle Status-Struktur."""
        try:
            with open(CONFIG['JSON_STATUS_FILE'], 'w', encoding='utf-8') as file:
                json.dump(self.status_data, file, indent=2, ensure_ascii=False)
            self.logger.debug("Status gespeichert")
        except Exception as e:
            self.logger.error(f"Fehler beim Speichern des Status: {e}")
    
    def send_email_via_brevo(self, recipient: str, subject: str, content: str) -> bool:
        """
        Sendet eine E-Mail über die Brevo API.
        
        Args:
            recipient: E-Mail-Adresse des Empfängers
            subject: E-Mail-Betreff
            content: E-Mail-Inhalt
            
        Returns:
            bool: True wenn erfolgreich gesendet, False andernfalls
        """
        headers = {
            'accept': 'application/json',
            'api-key': CONFIG['BREVO_API_KEY'],
            'content-type': 'application/json'
        }
        
        data = {
            'sender': {
                'name': CONFIG['SENDER_NAME'],
                'email': CONFIG['SENDER_EMAIL']
            },
            'to': [
                {
                    'email': recipient,
                    'name': recipient.split('@')[0]
                }
            ],
            'subject': subject,
            'htmlContent': f'<html><body>{content}</body></html>',
            'textContent': content
        }
        
        try:
            response = requests.post(
                CONFIG['BREVO_API_URL'],
                headers=headers,
                json=data,
                timeout=30
            )
            
            if response.status_code == 201:
                self.logger.info(f"E-Mail erfolgreich gesendet an: {recipient}")
                return True
            else:
                self.logger.error(f"Brevo API Fehler: {response.status_code} - {response.text}")
                return False
                
        except requests.exceptions.RequestException as e:
            self.logger.error(f"Netzwerkfehler beim Senden der E-Mail: {e}")
            return False
        except Exception as e:
            self.logger.error(f"Unerwarteter Fehler beim Senden der E-Mail: {e}")
            return False
    
    def check_for_responses(self) -> List[str]:
        """
        Prüft das IMAP-Postfach auf neue Antworten.
        
        Returns:
            List[str]: Liste der E-Mail-Adressen, die geantwortet haben
        """
        responses = []
        
        try:
            # IMAP-Verbindung aufbauen
            mail = imaplib.IMAP4_SSL(CONFIG['IMAP_SERVER'], CONFIG['IMAP_PORT'])
            mail.login(CONFIG['IMAP_EMAIL'], CONFIG['IMAP_PASSWORD'])
            mail.select(CONFIG['IMAP_FOLDER'])
            
            # Nach neuen E-Mails seit letzter Prüfung suchen
            search_criteria = 'UNSEEN'
            if self.status_data.get('last_check'):
                last_check = datetime.fromisoformat(self.status_data['last_check'])
                search_date = last_check.strftime('%d-%b-%Y')
                search_criteria = f'SINCE {search_date} UNSEEN'
            
            typ, data = mail.search(None, search_criteria)
            
            for num in data[0].split():
                typ, msg_data = mail.fetch(num, '(RFC822)')
                msg = email.message_from_bytes(msg_data[0][1])
                
                # Absender extrahieren
                sender = msg['From']
                if sender:
                    # E-Mail-Adresse aus From-Header extrahieren
                    sender_email = self._extract_email_from_header(sender)
                    if sender_email and self._is_campaign_response(sender_email):
                        responses.append(sender_email)
                        self.logger.info(f"Antwort erhalten von: {sender_email}")
            
            mail.close()
            mail.logout()
            
            # Zeitstempel der letzten Prüfung aktualisieren
            self.status_data['last_check'] = datetime.now().isoformat()
            
        except Exception as e:
            self.logger.error(f"Fehler beim Prüfen der E-Mails: {e}")
        
        return responses
    
    def _extract_email_from_header(self, header: str) -> Optional[str]:
        """Extrahiert E-Mail-Adresse aus E-Mail-Header."""
        try:
            # Header dekodieren falls nötig
            decoded_header = email.header.decode_header(header)[0][0]
            if isinstance(decoded_header, bytes):
                decoded_header = decoded_header.decode('utf-8')
            
            # E-Mail-Adresse extrahieren
            if '<' in decoded_header and '>' in decoded_header:
                start = decoded_header.find('<') + 1
                end = decoded_header.find('>')
                return decoded_header[start:end].strip()
            else:
                # Fallback: kompletter Header als E-Mail behandeln
                return decoded_header.strip()
        except Exception:
            return None
    
    def _is_campaign_response(self, sender_email: str) -> bool:
        """Prüft, ob die E-Mail-Adresse Teil der Kampagne ist."""
        campaign_emails = [row[0] for row in self.csv_data]
        return sender_email in campaign_emails
    
    def process_responses(self, responses: List[str]) -> None:
        """
        Verarbeitet eingehende Antworten.
        
        Args:
            responses: Liste der E-Mail-Adressen, die geantwortet haben
        """
        if responses:
            # Antworten zur Status-Datei hinzufügen
            for response_email in responses:
                if response_email not in [r['email'] for r in self.status_data['responses_received']]:
                    self.status_data['responses_received'].append({
                        'email': response_email,
                        'received_at': datetime.now().isoformat()
                    })
            
            # Status auf "paused" setzen
            old_status = self.status_data['status']
            self.status_data['status'] = 'paused'
            self._save_status()
            
            self.logger.info(f"Kampagne pausiert aufgrund von {len(responses)} Antwort(en)")
            self.logger.info(f"Status geändert von '{old_status}' zu 'paused'")
    
    def should_send_next_email(self) -> bool:
        """
        Prüft, ob die nächste E-Mail gesendet werden soll.
        
        Returns:
            bool: True wenn nächste E-Mail gesendet werden soll
        """
        # Prüfen ob pausiert
        if self.status_data['status'] == 'paused':
            return False
        
        # Prüfen ob alle E-Mails bereits gesendet
        if self.status_data['current_email'] >= len(self.csv_data):
            self.logger.info("Alle E-Mails der Kampagne wurden gesendet")
            return False
        
        # Prüfen ob genug Zeit vergangen ist
        last_sent = self.status_data.get('last_sent')
        if last_sent:
            last_sent_time = datetime.fromisoformat(last_sent)
            wait_until = last_sent_time + timedelta(days=CONFIG['WAIT_DAYS_BEFORE_NEXT'])
            
            if datetime.now() < wait_until:
                remaining_time = wait_until - datetime.now()
                self.logger.debug(f"Warten noch {remaining_time} bis zur nächsten E-Mail")
                return False
        
        return True
    
    def send_next_email(self) -> bool:
        """
        Sendet die nächste E-Mail aus der CSV-Liste.
        
        Returns:
            bool: True wenn erfolgreich gesendet
        """
        current_index = self.status_data['current_email']
        
        if current_index >= len(self.csv_data):
            self.logger.info("Keine weiteren E-Mails zu senden")
            return False
        
        # E-Mail-Daten aus CSV extrahieren
        email_data = self.csv_data[current_index]
        recipient = email_data[0]
        subject = email_data[1]
        content = email_data[2]
        
        # E-Mail senden
        if self.send_email_via_brevo(recipient, subject, content):
            # Status aktualisieren
            self.status_data['current_email'] += 1
            self.status_data['last_sent'] = datetime.now().isoformat()
            self.status_data['emails_sent'].append({
                'email': recipient,
                'subject': subject,
                'sent_at': datetime.now().isoformat(),
                'index': current_index
            })
            self._save_status()
            
            self.logger.info(f"E-Mail {current_index + 1} von {len(self.csv_data)} gesendet")
            return True
        else:
            self.logger.error(f"Fehler beim Senden der E-Mail an {recipient}")
            return False
    
    def resume_campaign(self) -> None:
        """Setzt eine pausierte Kampagne fort."""
        if self.status_data['status'] == 'paused':
            self.status_data['status'] = 'active'
            self._save_status()
            self.logger.info("Kampagne wurde manuell fortgesetzt")
    
    def pause_campaign(self) -> None:
        """Pausiert die Kampagne manuell."""
        if self.status_data['status'] == 'active':
            self.status_data['status'] = 'paused'
            self._save_status()
            self.logger.info("Kampagne wurde manuell pausiert")
    
    def get_campaign_stats(self) -> Dict:
        """
        Gibt Statistiken über die Kampagne zurück.
        
        Returns:
            Dict: Kampagnen-Statistiken
        """
        total_emails = len(self.csv_data)
        sent_emails = len(self.status_data['emails_sent'])
        responses = len(self.status_data['responses_received'])
        
        return {
            'status': self.status_data['status'],
            'total_emails': total_emails,
            'emails_sent': sent_emails,
            'responses_received': responses,
            'remaining_emails': total_emails - sent_emails,
            'response_rate': responses / sent_emails * 100 if sent_emails > 0 else 0,
            'last_sent': self.status_data.get('last_sent'),
            'current_email_index': self.status_data['current_email']
        }
    
    def check_responses_job(self) -> None:
        """
        TIMER 1: Prüft alle 5 Minuten auf E-Mail-Antworten.
        Diese Funktion läuft häufig und macht nur Response-Checking.
        """
        self.logger.info("🔍 Response-Check gestartet...")
        
        try:
            # Status neu laden (für manuelle Änderungen)
            self._load_or_create_status()
            
            # Nur auf Antworten prüfen - nichts anderes!
            responses = self.check_for_responses()
            
            if responses:
                self.process_responses(responses)
                self.logger.info(f"📬 {len(responses)} Antwort(en) verarbeitet - Kampagne pausiert")
            else:
                self.logger.debug("📭 Keine neuen Antworten gefunden")
            
        except Exception as e:
            self.logger.error(f"❌ Fehler beim Response-Check: {e}")
    
    def send_email_job(self) -> None:
        """
        TIMER 2: Prüft weniger häufig, ob eine neue E-Mail gesendet werden soll.
        Diese Funktion läuft seltener und macht nur E-Mail-Versendung.
        """
        self.logger.info("📤 E-Mail-Send-Check gestartet...")
        
        try:
            # Status neu laden (für manuelle Änderungen)
            self._load_or_create_status()
            
            # Prüfen ob nächste E-Mail gesendet werden soll
            if self.should_send_next_email():
                success = self.send_next_email()
                if success:
                    self.logger.info("✅ Nächste E-Mail erfolgreich gesendet")
                else:
                    self.logger.error("❌ Fehler beim Senden der E-Mail")
            else:
                # Grund loggen warum nicht gesendet wird
                if self.status_data['status'] == 'paused':
                    self.logger.info("⏸️ Kampagne ist pausiert - keine E-Mail gesendet")
                elif self.status_data['current_email'] >= len(self.csv_data):
                    self.logger.info("🏁 Alle E-Mails bereits gesendet")
                else:
                    self.logger.info("⏰ Noch nicht Zeit für nächste E-Mail")
            
            # Kurze Statistiken loggen
            stats = self.get_campaign_stats()
            self.logger.info(f"📊 Status: {stats['status']}, "
                           f"Gesendet: {stats['emails_sent']}/{stats['total_emails']}, "
                           f"Antworten: {stats['responses_received']}")
            
        except Exception as e:
            self.logger.error(f"❌ Fehler beim E-Mail-Send-Check: {e}")
    
    def start_dual_scheduler(self) -> None:
        """Startet den APScheduler mit ZWEI separaten Jobs."""
        executors = {
            'default': ThreadPoolExecutor(2)  # 2 Threads für 2 Jobs
        }
        
        self.scheduler = BlockingScheduler(executors=executors)
        
        # JOB 1: Response-Check alle 5 Minuten
        self.scheduler.add_job(
            func=self.check_responses_job,
            trigger='interval',
            minutes=CONFIG['EMAIL_CHECK_INTERVAL_MINUTES'],
            id='response_check_job',
            replace_existing=True
        )
        
        # JOB 2: E-Mail-Send-Check alle 60 Minuten (oder deine gewünschte Zeit)
        self.scheduler.add_job(
            func=self.send_email_job,
            trigger='interval',
            minutes=CONFIG['EMAIL_SEND_INTERVAL_MINUTES'],
            id='email_send_job',
            replace_existing=True
        )
        
        # Beide Jobs sofort einmal ausführen (mit kleinem Versatz)
        self.scheduler.add_job(
            func=self.check_responses_job,
            trigger='date',
            run_date=datetime.now() + timedelta(seconds=5),
            id='initial_response_check'
        )
        
        self.scheduler.add_job(
            func=self.send_email_job,
            trigger='date',
            run_date=datetime.now() + timedelta(seconds=10),
            id='initial_send_check'
        )
        
        self.logger.info(f"🚀 Dual-Scheduler gestartet:")
        self.logger.info(f"   📬 Response-Check alle {CONFIG['EMAIL_CHECK_INTERVAL_MINUTES']} Minuten")
        self.logger.info(f"   📤 E-Mail-Send-Check alle {CONFIG['EMAIL_SEND_INTERVAL_MINUTES']} Minuten")
        
        try:
            self.scheduler.start()
        except (KeyboardInterrupt, SystemExit):
            self.logger.info("🛑 Scheduler durch Benutzer gestoppt")
            self.scheduler.shutdown()
    
    def show_timer_status(self) -> None:
        """Zeigt den Status beider Timer an."""
        if self.scheduler and self.scheduler.running:
            jobs = self.scheduler.get_jobs()
            print("\n" + "="*50)
            print("TIMER-STATUS")
            print("="*50)
            for job in jobs:
                if 'initial' not in job.id:  # Initiale Jobs nicht anzeigen
                    next_run = job.next_run_time
                    if next_run:
                        remaining = next_run - datetime.now(next_run.tzinfo)
                        print(f"{job.id}: Nächster Lauf in {remaining}")
                    else:
                        print(f"{job.id}: Nicht geplant")
            print("="*50 + "\n")
        else:
            print("⚠️ Scheduler läuft nicht")

    def scheduled_job(self) -> None:
        """Alte Hauptfunktion (für Rückwärtskompatibilität)."""
        self.logger.info("Geplante Prüfung gestartet...")
        
        try:
            # Status neu laden (für manuelle Änderungen)
            self._load_or_create_status()
            
            # Auf Antworten prüfen
            responses = self.check_for_responses()
            
            # Antworten verarbeiten
            if responses:
                self.process_responses(responses)
                return  # Beenden nach Pause
            
            # Prüfen ob nächste E-Mail gesendet werden soll
            if self.should_send_next_email():
                success = self.send_next_email()
                if success:
                    self.logger.info("Nächste E-Mail erfolgreich gesendet")
            
            # Statistiken loggen
            stats = self.get_campaign_stats()
            self.logger.info(f"Status: {stats['status']}, "
                           f"Gesendet: {stats['emails_sent']}/{stats['total_emails']}, "
                           f"Antworten: {stats['responses_received']}")
            
        except Exception as e:
            self.logger.error(f"Fehler in geplanter Aufgabe: {e}")
    
    def start_scheduler(self) -> None:
        """Startet den APScheduler (alte Version für Rückwärtskompatibilität)."""
        executors = {
            'default': ThreadPoolExecutor(1)
        }
        
        self.scheduler = BlockingScheduler(executors=executors)
        
        # Job alle 5 Minuten ausführen
        self.scheduler.add_job(
            func=self.scheduled_job,
            trigger='interval',
            minutes=CONFIG['EMAIL_CHECK_INTERVAL_MINUTES'],
            id='email_campaign_job',
            replace_existing=True
        )
        
        # Sofort einmal ausführen
        self.scheduler.add_job(
            func=self.scheduled_job,
            trigger='date',
            run_date=datetime.now() + timedelta(seconds=5),
            id='initial_job'
        )
        
        self.logger.info(f"Scheduler gestartet - Prüfung alle {CONFIG['EMAIL_CHECK_INTERVAL_MINUTES']} Minuten")
        
        try:
            self.scheduler.start()
        except (KeyboardInterrupt, SystemExit):
            self.logger.info("Scheduler durch Benutzer gestoppt")
            self.scheduler.shutdown()


# =============================================================================
# HILFSFUNKTIONEN
# =============================================================================

def print_campaign_status(automation: EmailAutomation) -> None:
    """Gibt den aktuellen Kampagnenstatus aus."""
    stats = automation.get_campaign_stats()
    
    print("\n" + "="*50)
    print("KAMPAGNEN-STATUS")
    print("="*50)
    print(f"Status: {stats['status']}")
    print(f"Gesendete E-Mails: {stats['emails_sent']} / {stats['total_emails']}")
    print(f"Verbleibende E-Mails: {stats['remaining_emails']}")
    print(f"Erhaltene Antworten: {stats['responses_received']}")
    print(f"Antwort-Rate: {stats['response_rate']:.1f}%")
    print(f"Letzte E-Mail gesendet: {stats['last_sent']}")
    print("="*50 + "\n")


def interactive_menu(automation: EmailAutomation) -> None:
    """Interaktives Menü für manuelle Steuerung mit Dual-Timer Support."""
    while True:
        print("\n" + "="*40)
        print("E-MAIL-AUTOMATISIERUNG - STEUERUNG")
        print("="*40)
        print("1. Status anzeigen")
        print("2. Timer-Status anzeigen")
        print("3. Kampagne pausieren")
        print("4. Kampagne fortsetzen")
        print("5. Nächste E-Mail sofort senden")
        print("6. Response-Check sofort ausführen")
        print("7. Dual-Scheduler starten")
        print("8. Einfacher Scheduler starten (alte Version)")
        print("9. Beenden")
        print("-"*40)
        
        choice = input("Wählen Sie eine Option (1-9): ").strip()
        
        if choice == '1':
            print_campaign_status(automation)
        elif choice == '2':
            automation.show_timer_status()
        elif choice == '3':
            automation.pause_campaign()
            print("Kampagne pausiert.")
        elif choice == '4':
            automation.resume_campaign()
            print("Kampagne fortgesetzt.")
        elif choice == '5':
            automation.send_email_job()  # Manuell ausführen
        elif choice == '6':
            automation.check_responses_job()  # Manuell ausführen
        elif choice == '7':
            print("Dual-Scheduler wird gestartet... (CTRL+C zum Stoppen)")
            automation.start_dual_scheduler()
        elif choice == '8':
            print("Einfacher Scheduler wird gestartet... (CTRL+C zum Stoppen)")
            automation.start_scheduler()
        elif choice == '9':
            print("Programm beendet.")
            break
        else:
            print("Ungültige Auswahl.")


# =============================================================================
# HAUPTFUNKTION
# =============================================================================

def main():
    """Hauptfunktion des Scripts mit Dual-Timer Support."""
    print("E-Mail-Automatisierung mit Dual-Timer System")
    print("="*45)
    
    # Logging konfigurieren
    setup_logging()
    logger = logging.getLogger(__name__)
    
    try:
        # Automatisierung initialisieren
        automation = EmailAutomation()
        
        # Initiale Statistiken anzeigen
        print_campaign_status(automation)
        
        # Timer-Konfiguration anzeigen
        print("TIMER-KONFIGURATION:")
        print(f"📬 Response-Check: alle {CONFIG['EMAIL_CHECK_INTERVAL_MINUTES']} Minuten")
        print(f"📤 E-Mail-Send-Check: alle {CONFIG['EMAIL_SEND_INTERVAL_MINUTES']} Minuten")
        print(f"⏱️ Wartezeit zwischen E-Mails: {CONFIG['WAIT_DAYS_BEFORE_NEXT']} Tage\n")
        
        # Konfiguration prüfen
        if CONFIG['BREVO_API_KEY'] == 'your_brevo_api_key_here':
            print("⚠️ WARNUNG: Bitte konfigurieren Sie Ihren Brevo API-Schlüssel!")
            print("   Bearbeiten Sie die CONFIG-Sektion im Script.")
        
        if CONFIG['IMAP_EMAIL'] == 'your-email@gmail.com':
            print("⚠️ WARNUNG: Bitte konfigurieren Sie Ihre IMAP-Zugangsdaten!")
            print("   Bearbeiten Sie die CONFIG-Sektion im Script.")
        
        # Interaktives Menü starten
        interactive_menu(automation)
        
    except Exception as e:
        logger.error(f"Kritischer Fehler in main(): {e}")
        print(f"❌ Kritischer Fehler: {e}")
        return 1
    
    return 0


if __name__ == "__main__":
    exit(main())
