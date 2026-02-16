#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
E-Mail-Automatisierung mit Brevo API
Modernisierte Version mit aktueller brevo_python SDK und Background-Scheduler
"""

import csv
import json
import imaplib
import email
import logging
import time
import threading
import os
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.executors.pool import ThreadPoolExecutor
import email.header
from dotenv import load_dotenv

# .env-Datei laden
load_dotenv()

# Brevo SDK Import
try:
    import brevo_python
    from brevo_python.rest import ApiException
    BREVO_SDK_AVAILABLE = True
except ImportError:
    BREVO_SDK_AVAILABLE = False
    print("⚠️ WARNUNG: brevo_python nicht installiert!")
    print("   Installieren Sie es mit: pip install brevo-python")
    print("   Fallback auf requests-basierte Implementierung...")
    import requests

# =============================================================================
# KONFIGURATION
# =============================================================================

CONFIG = {
    # Brevo API Konfiguration (aus .env geladen)
    'BREVO_API_KEY': os.getenv('BREVO_API_KEY', 'your_brevo_api_key_here'),
    'BREVO_API_URL': os.getenv('BREVO_API_URL', 'https://api.brevo.com/v3/smtp/email'),
    'SENDER_EMAIL': os.getenv('SENDER_EMAIL', 'your-sender@domain.com'),
    'SENDER_NAME': os.getenv('SENDER_NAME', 'Your Name'),

    # IMAP Konfiguration (aus .env geladen)
    'IMAP_SERVER': os.getenv('IMAP_SERVER', 'imap.your-provider.com'),
    'IMAP_PORT': int(os.getenv('IMAP_PORT', '993')),
    'IMAP_EMAIL': os.getenv('IMAP_EMAIL', 'your-email@domain.com'),
    'IMAP_PASSWORD': os.getenv('IMAP_PASSWORD', 'your_password_here'),
    'IMAP_FOLDER': os.getenv('IMAP_FOLDER', 'INBOX'),
    
    # Dateipfade
    'CSV_FILE': 'email_campaign.csv',
    'JSON_STATUS_FILE': 'campaign_status.json',
    
    # Timer-Parameter (GETRENNT!)
    'EMAIL_CHECK_INTERVAL_MINUTES': 5,     # Prüfung auf Antworten alle 5 Min
    'EMAIL_SEND_INTERVAL_MINUTES': 60,     # Prüfung für nächste E-Mail alle 60 Min
    'WAIT_DAYS_BEFORE_NEXT': 3,            # Warten zwischen E-Mails
    
    # Erweiterte Optionen
    'USE_SDK': True,  # True = SDK verwenden (empfohlen), False = HTTP-Requests
    'ENABLE_TRACKING': True,  # E-Mail-Öffnungen und Klicks tracken
    'ENABLE_REPLY_TO': True,  # Reply-To Header setzen
    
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
# BREVO EMAIL SENDER - Moderne Implementierung
# =============================================================================

class BrevoEmailSender:
    """Kapselt die E-Mail-Versendung über Brevo mit SDK oder HTTP-Fallback."""
    
    def __init__(self, config: dict):
        """Initialisiert den Brevo Email Sender."""
        self.config = config
        self.logger = logging.getLogger(__name__)
        self.api_instance = None
        
        # SDK initialisieren wenn verfügbar und gewünscht
        if BREVO_SDK_AVAILABLE and config.get('USE_SDK', True):
            self._initialize_sdk()
    
    def _initialize_sdk(self):
        """Initialisiert die Brevo SDK."""
        try:
            configuration = brevo_python.Configuration()
            configuration.api_key['api-key'] = self.config['BREVO_API_KEY']
            
            # API-Instanz erstellen (SMTPApi ist korrekt für Transactional Emails)
            self.api_instance = brevo_python.TransactionalEmailsApi(
                brevo_python.ApiClient(configuration)
            )
            self.logger.info("✅ Brevo SDK erfolgreich initialisiert")
        except Exception as e:
            self.logger.error(f"❌ Fehler bei SDK-Initialisierung: {e}")
            self.api_instance = None
    
    def send_email(self, recipient: str, subject: str, content: str, 
                   tags: Optional[List[str]] = None) -> Tuple[bool, Optional[str]]:
        """
        Sendet eine E-Mail über Brevo (SDK oder HTTP-Fallback).
        
        Args:
            recipient: E-Mail-Adresse des Empfängers
            subject: E-Mail-Betreff
            content: E-Mail-Inhalt (Text)
            tags: Optionale Tags für die E-Mail
            
        Returns:
            Tuple[bool, Optional[str]]: (Erfolgreich, Message-ID oder None)
        """
        # Versuche zuerst SDK wenn verfügbar
        if self.api_instance and BREVO_SDK_AVAILABLE:
            return self._send_via_sdk(recipient, subject, content, tags)
        else:
            return self._send_via_http(recipient, subject, content, tags)
    
    def _send_via_sdk(self, recipient: str, subject: str, content: str,
                      tags: Optional[List[str]] = None) -> Tuple[bool, Optional[str]]:
        """Sendet E-Mail über die offizielle Brevo SDK."""
        try:
            # E-Mail-Objekt erstellen
            send_smtp_email = brevo_python.SendSmtpEmail(
                to=[{
                    "email": recipient,
                    "name": recipient.split('@')[0]
                }],
                subject=subject,
                html_content=f'<html><body><p>{content}</p></body></html>',
                text_content=content,
                sender={
                    "name": self.config['SENDER_NAME'],
                    "email": self.config['SENDER_EMAIL']
                }
            )
            
            # Optionale Features hinzufügen
            if self.config.get('ENABLE_REPLY_TO'):
                send_smtp_email.reply_to = {
                    "email": self.config['SENDER_EMAIL'],
                    "name": self.config['SENDER_NAME']
                }
            
            if tags:
                send_smtp_email.tags = tags
            
            # Headers für Tracking
            if self.config.get('ENABLE_TRACKING'):
                send_smtp_email.headers = {
                    "X-Mailin-Track": "1",
                    "X-Mailin-TrackLinks": "1"
                }
            
            # E-Mail senden
            api_response = self.api_instance.send_transac_email(send_smtp_email)
            message_id = getattr(api_response, 'message_id', 'unknown')
            
            self.logger.info(f"✅ E-Mail via SDK gesendet an {recipient} (ID: {message_id})")
            return True, message_id
            
        except ApiException as e:
            self.logger.error(f"❌ Brevo API Fehler: {e.status} - {e.body}")
            return False, None
        except Exception as e:
            self.logger.error(f"❌ Unerwarteter SDK-Fehler: {e}")
            # Fallback auf HTTP versuchen
            self.logger.info("🔄 Versuche HTTP-Fallback...")
            return self._send_via_http(recipient, subject, content, tags)
    
    def _send_via_http(self, recipient: str, subject: str, content: str,
                       tags: Optional[List[str]] = None) -> Tuple[bool, Optional[str]]:
        """Fallback: Sendet E-Mail über direkte HTTP-Requests."""
        if not BREVO_SDK_AVAILABLE or not self.config.get('USE_SDK', True):
            self.logger.debug("📡 Verwende HTTP-API für E-Mail-Versand")
        
        headers = {
            'accept': 'application/json',
            'api-key': self.config['BREVO_API_KEY'],
            'content-type': 'application/json'
        }
        
        data = {
            'sender': {
                'name': self.config['SENDER_NAME'],
                'email': self.config['SENDER_EMAIL']
            },
            'to': [{
                'email': recipient,
                'name': recipient.split('@')[0]
            }],
            'subject': subject,
            'htmlContent': f'<html><body><p>{content}</p></body></html>',
            'textContent': content
        }
        
        # Optionale Features
        if self.config.get('ENABLE_REPLY_TO'):
            data['replyTo'] = {
                'email': self.config['SENDER_EMAIL'],
                'name': self.config['SENDER_NAME']
            }
        
        if tags:
            data['tags'] = tags
        
        if self.config.get('ENABLE_TRACKING'):
            data['headers'] = {
                'X-Mailin-Track': '1',
                'X-Mailin-TrackLinks': '1'
            }
        
        try:
            response = requests.post(
                self.config['BREVO_API_URL'],
                headers=headers,
                json=data,
                timeout=30
            )
            
            if response.status_code == 201:
                response_data = response.json()
                message_id = response_data.get('messageId', 'unknown')
                self.logger.info(f"✅ E-Mail via HTTP gesendet an {recipient} (ID: {message_id})")
                return True, message_id
            else:
                self.logger.error(f"❌ HTTP API Fehler: {response.status_code} - {response.text}")
                return False, None
                
        except requests.exceptions.RequestException as e:
            self.logger.error(f"❌ Netzwerkfehler: {e}")
            return False, None
        except Exception as e:
            self.logger.error(f"❌ Unerwarteter HTTP-Fehler: {e}")
            return False, None

# =============================================================================
# HAUPTKLASSE - Email Automation
# =============================================================================

class EmailAutomation:
    """Hauptklasse für die E-Mail-Automatisierung mit Background-Scheduler."""
    
    def __init__(self):
        """Initialisiert die E-Mail-Automatisierung."""
        self.logger = logging.getLogger(__name__)
        self.csv_data = []
        self.status_data = {}
        self.scheduler = None
        self.scheduler_running = False
        self.scheduler_lock = threading.Lock()
        
        # Brevo Sender initialisieren
        self.email_sender = BrevoEmailSender(CONFIG)
        
        # Daten laden
        self._load_csv_data()
        self._load_or_create_status()
        
        # SDK-Status anzeigen
        self._show_sdk_status()
    
    def _show_sdk_status(self):
        """Zeigt den Status der Brevo SDK-Integration an."""
        print("\n" + "="*50)
        print("BREVO SDK STATUS")
        print("="*50)
        
        if BREVO_SDK_AVAILABLE:
            print("✅ Brevo Python SDK installiert")
            if CONFIG.get('USE_SDK', True):
                print("✅ SDK-Modus aktiviert (empfohlen)")
            else:
                print("⚠️ SDK deaktiviert - verwende HTTP-Fallback")
        else:
            print("⚠️ Brevo Python SDK NICHT installiert")
            print("   Installieren mit: pip install brevo-python")
            print("📡 Verwende HTTP-Fallback für E-Mail-Versand")
        
        print("="*50 + "\n")
    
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
            
            self.logger.info(f"📊 CSV-Daten geladen: {len(self.csv_data)} E-Mails")
            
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
        
        self.logger.info(f"📝 Beispiel-CSV erstellt: {CONFIG['CSV_FILE']}")
    
    def _load_or_create_status(self) -> None:
        """Lädt oder erstellt die JSON-Status-Datei."""
        status_path = Path(CONFIG['JSON_STATUS_FILE'])
        
        if status_path.exists():
            try:
                with open(status_path, 'r', encoding='utf-8') as file:
                    self.status_data = json.load(file)
                self.logger.info("📂 Status-Datei geladen")
            except (json.JSONDecodeError, Exception) as e:
                self.logger.error(f"Fehler beim Laden der Status-Datei: {e}")
                self._create_initial_status()
        else:
            self._create_initial_status()
    
    def _create_initial_status(self) -> None:
        """Erstellt die initiale Status-Struktur."""
        self.status_data = {
            "status": "active",
            "current_email": 0,
            "last_sent": None,
            "last_check": None,
            "emails_sent": [],
            "responses_received": [],
            "message_ids": {},  # Neu: Speichert Brevo Message-IDs
            "campaign_stats": {  # Neu: Erweiterte Statistiken
                "total_sent": 0,
                "total_delivered": 0,
                "total_opened": 0,
                "total_clicked": 0
            }
        }
        self._save_status()
        self.logger.info("📄 Initiale Status-Datei erstellt")
    
    def _save_status(self) -> None:
        """Speichert die aktuelle Status-Struktur."""
        try:
            with open(CONFIG['JSON_STATUS_FILE'], 'w', encoding='utf-8') as file:
                json.dump(self.status_data, file, indent=2, ensure_ascii=False)
            self.logger.debug("💾 Status gespeichert")
        except Exception as e:
            self.logger.error(f"Fehler beim Speichern des Status: {e}")
    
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
                    sender_email = self._extract_email_from_header(sender)
                    if sender_email and self._is_campaign_response(sender_email):
                        responses.append(sender_email)
                        self.logger.info(f"📬 Antwort erhalten von: {sender_email}")
            
            mail.close()
            mail.logout()
            
            # Zeitstempel der letzten Prüfung aktualisieren
            self.status_data['last_check'] = datetime.now().isoformat()
            
        except Exception as e:
            self.logger.error(f"❌ Fehler beim Prüfen der E-Mails: {e}")
        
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
            
            self.logger.info(f"⏸️ Kampagne pausiert aufgrund von {len(responses)} Antwort(en)")
            self.logger.info(f"📊 Status geändert von '{old_status}' zu 'paused'")
    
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
            self.logger.info("🏁 Alle E-Mails der Kampagne wurden gesendet")
            return False
        
        # Prüfen ob genug Zeit vergangen ist
        last_sent = self.status_data.get('last_sent')
        if last_sent:
            last_sent_time = datetime.fromisoformat(last_sent)
            wait_until = last_sent_time + timedelta(days=CONFIG['WAIT_DAYS_BEFORE_NEXT'])
            
            if datetime.now() < wait_until:
                remaining_time = wait_until - datetime.now()
                self.logger.debug(f"⏰ Warten noch {remaining_time} bis zur nächsten E-Mail")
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
            self.logger.info("📭 Keine weiteren E-Mails zu senden")
            return False
        
        # E-Mail-Daten aus CSV extrahieren
        email_data = self.csv_data[current_index]
        recipient = email_data[0]
        subject = email_data[1]
        content = email_data[2]
        
        # Tags für Tracking hinzufügen
        tags = [f"campaign_{current_index}", "automated"]
        
        # E-Mail über Brevo senden
        success, message_id = self.email_sender.send_email(
            recipient, subject, content, tags
        )
        
        if success:
            # Status aktualisieren
            self.status_data['current_email'] += 1
            self.status_data['last_sent'] = datetime.now().isoformat()
            self.status_data['emails_sent'].append({
                'email': recipient,
                'subject': subject,
                'sent_at': datetime.now().isoformat(),
                'index': current_index,
                'message_id': message_id
            })
            
            # Message-ID speichern für späteres Tracking
            if message_id:
                self.status_data['message_ids'][recipient] = message_id
            
            # Kampagnen-Statistiken aktualisieren
            self.status_data['campaign_stats']['total_sent'] += 1
            
            self._save_status()
            
            self.logger.info(f"📨 E-Mail {current_index + 1} von {len(self.csv_data)} gesendet")
            return True
        else:
            self.logger.error(f"❌ Fehler beim Senden der E-Mail an {recipient}")
            return False
    
    def resume_campaign(self) -> None:
        """Setzt eine pausierte Kampagne fort."""
        if self.status_data['status'] == 'paused':
            self.status_data['status'] = 'active'
            self._save_status()
            self.logger.info("▶️ Kampagne wurde manuell fortgesetzt")
    
    def pause_campaign(self) -> None:
        """Pausiert die Kampagne manuell."""
        if self.status_data['status'] == 'active':
            self.status_data['status'] = 'paused'
            self._save_status()
            self.logger.info("⏸️ Kampagne wurde manuell pausiert")
    
    def reset_campaign(self) -> None:
        """Setzt die gesamte Kampagne zurück."""
        with self.scheduler_lock:
            self.status_data = {
                "status": "active",
                "current_email": 0,
                "last_sent": None,
                "last_check": None,
                "emails_sent": [],
                "responses_received": [],
                "message_ids": {},
                "campaign_stats": {
                    "total_sent": 0,
                    "total_delivered": 0,
                    "total_opened": 0,
                    "total_clicked": 0
                }
            }
            self._save_status()
            self.logger.info("🔄 Kampagne wurde komplett zurückgesetzt")
    
    def get_campaign_stats(self) -> Dict:
        """
        Gibt erweiterte Statistiken über die Kampagne zurück.
        
        Returns:
            Dict: Kampagnen-Statistiken
        """
        total_emails = len(self.csv_data)
        sent_emails = len(self.status_data['emails_sent'])
        responses = len(self.status_data['responses_received'])
        
        stats = {
            'status': self.status_data['status'],
            'scheduler_running': self.scheduler_running,
            'total_emails': total_emails,
            'emails_sent': sent_emails,
            'responses_received': responses,
            'remaining_emails': total_emails - sent_emails,
            'response_rate': responses / sent_emails * 100 if sent_emails > 0 else 0,
            'last_sent': self.status_data.get('last_sent'),
            'current_email_index': self.status_data['current_email'],
            'campaign_performance': self.status_data.get('campaign_stats', {}),
            'sdk_mode': 'Brevo SDK' if (BREVO_SDK_AVAILABLE and CONFIG.get('USE_SDK', True)) else 'HTTP Fallback'
        }
        
        return stats
    
    def check_responses_job(self) -> None:
        """
        TIMER 1: Prüft alle X Minuten auf E-Mail-Antworten.
        """
        self.logger.info("🔍 Response-Check gestartet...")
        
        try:
            # Status neu laden
            self._load_or_create_status()
            
            # Auf Antworten prüfen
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
        TIMER 2: Prüft ob eine neue E-Mail gesendet werden soll.
        """
        self.logger.info("📤 E-Mail-Send-Check gestartet...")
        
        try:
            # Status neu laden
            self._load_or_create_status()
            
            # Prüfen ob nächste E-Mail gesendet werden soll
            if self.should_send_next_email():
                success = self.send_next_email()
                if success:
                    self.logger.info("✅ Nächste E-Mail erfolgreich gesendet")
                else:
                    self.logger.error("❌ Fehler beim Senden der E-Mail")
            else:
                # Grund loggen
                if self.status_data['status'] == 'paused':
                    self.logger.info("⏸️ Kampagne ist pausiert - keine E-Mail gesendet")
                elif self.status_data['current_email'] >= len(self.csv_data):
                    self.logger.info("🏁 Alle E-Mails bereits gesendet")
                else:
                    self.logger.info("⏰ Noch nicht Zeit für nächste E-Mail")
            
            # Statistiken loggen
            stats = self.get_campaign_stats()
            self.logger.info(f"📊 Status: {stats['status']}, "
                           f"Gesendet: {stats['emails_sent']}/{stats['total_emails']}, "
                           f"Antworten: {stats['responses_received']}, "
                           f"Modus: {stats['sdk_mode']}")
            
        except Exception as e:
            self.logger.error(f"❌ Fehler beim E-Mail-Send-Check: {e}")
    
    def start_background_scheduler(self) -> bool:
        """
        Startet den Background-Scheduler in einem separaten Thread.
        
        Returns:
            bool: True wenn erfolgreich gestartet
        """
        with self.scheduler_lock:
            if self.scheduler_running:
                self.logger.warning("⚠️ Scheduler läuft bereits!")
                return False
            
            try:
                # Background-Scheduler erstellen
                executors = {
                    'default': ThreadPoolExecutor(2)
                }
                
                self.scheduler = BackgroundScheduler(executors=executors)
                
                # JOB 1: Response-Check
                self.scheduler.add_job(
                    func=self.check_responses_job,
                    trigger='interval',
                    minutes=CONFIG['EMAIL_CHECK_INTERVAL_MINUTES'],
                    id='response_check_job',
                    replace_existing=True
                )
                
                # JOB 2: E-Mail-Send-Check
                self.scheduler.add_job(
                    func=self.send_email_job,
                    trigger='interval',
                    minutes=CONFIG['EMAIL_SEND_INTERVAL_MINUTES'],
                    id='email_send_job',
                    replace_existing=True
                )
                
                # Scheduler starten
                self.scheduler.start()
                self.scheduler_running = True
                
                # Initiale Jobs nach kurzer Verzögerung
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
                
                self.logger.info(f"🚀 Background-Scheduler gestartet:")
                self.logger.info(f"   📬 Response-Check alle {CONFIG['EMAIL_CHECK_INTERVAL_MINUTES']} Minuten")
                self.logger.info(f"   📤 E-Mail-Send-Check alle {CONFIG['EMAIL_SEND_INTERVAL_MINUTES']} Minuten")
                
                return True
                
            except Exception as e:
                self.logger.error(f"❌ Fehler beim Starten des Schedulers: {e}")
                self.scheduler_running = False
                return False
    
    def stop_background_scheduler(self) -> bool:
        """
        Stoppt den Background-Scheduler.
        
        Returns:
            bool: True wenn erfolgreich gestoppt
        """
        with self.scheduler_lock:
            if not self.scheduler_running or not self.scheduler:
                self.logger.warning("⚠️ Scheduler läuft nicht!")
                return False
            
            try:
                self.scheduler.shutdown(wait=True)
                self.scheduler = None
                self.scheduler_running = False
                self.logger.info("🛑 Background-Scheduler gestoppt")
                return True
                
            except Exception as e:
                self.logger.error(f"❌ Fehler beim Stoppen des Schedulers: {e}")
                return False
    
    def show_scheduler_status(self) -> None:
        """Zeigt den Status des Background-Schedulers an."""
        with self.scheduler_lock:
            print("\n" + "="*60)
            print("SCHEDULER-STATUS")
            print("="*60)
            
            if self.scheduler_running and self.scheduler:
                print("✅ Background-Scheduler läuft")
                
                try:
                    jobs = self.scheduler.get_jobs()
                    print(f"\n📋 Aktive Jobs: {len(jobs)}")
                    
                    for job in jobs:
                        if 'initial' not in job.id:
                            next_run = job.next_run_time
                            if next_run:
                                # Zeitzone-bewusste Berechnung
                                now = datetime.now(next_run.tzinfo) if next_run.tzinfo else datetime.now()
                                remaining = next_run - now
                                
                                # Format der verbleibenden Zeit
                                if remaining.days > 0:
                                    time_str = f"{remaining.days}d {remaining.seconds//3600}h {(remaining.seconds//60)%60}m"
                                elif remaining.seconds > 3600:
                                    time_str = f"{remaining.seconds//3600}h {(remaining.seconds//60)%60}m"
                                else:
                                    time_str = f"{(remaining.seconds//60)%60}m {remaining.seconds%60}s"
                                
                                job_name = "Response-Check" if "response" in job.id else "E-Mail-Send-Check"
                                print(f"   🔄 {job_name}: Nächster Lauf in {time_str}")
                            else:
                                print(f"   ⚠️ {job.id}: Nicht geplant")
                
                except Exception as e:
                    print(f"   ❌ Fehler beim Abrufen der Job-Informationen: {e}")
            else:
                print("❌ Background-Scheduler läuft NICHT")
                print("   Verwenden Sie Option 7 zum Starten")
            
            print("="*60 + "\n")

# =============================================================================
# HILFSFUNKTIONEN
# =============================================================================

def print_campaign_status(automation: EmailAutomation) -> None:
    """Gibt den erweiterten Kampagnenstatus aus."""
    stats = automation.get_campaign_stats()
    
    print("\n" + "="*60)
    print("KAMPAGNEN-STATUS")
    print("="*60)
    print(f"Status: {stats['status']}")
    print(f"Scheduler: {'🟢 Läuft' if stats['scheduler_running'] else '🔴 Gestoppt'}")
    print(f"SDK-Modus: {stats['sdk_mode']}")
    print(f"Gesendete E-Mails: {stats['emails_sent']} / {stats['total_emails']}")
    print(f"Verbleibende E-Mails: {stats['remaining_emails']}")
    print(f"Erhaltene Antworten: {stats['responses_received']}")
    print(f"Antwort-Rate: {stats['response_rate']:.1f}%")
    
    if stats.get('campaign_performance'):
        perf = stats['campaign_performance']
        print("\nKampagnen-Performance:")
        print(f"  Total gesendet: {perf.get('total_sent', 0)}")
        print(f"  Total zugestellt: {perf.get('total_delivered', 0)}")
        print(f"  Total geöffnet: {perf.get('total_opened', 0)}")
        print(f"  Total geklickt: {perf.get('total_clicked', 0)}")
    
    print(f"\nLetzte E-Mail gesendet: {stats['last_sent'] or 'Noch keine'}")
    
    # Nächste E-Mail Zeitpunkt berechnen
    if stats['last_sent'] and stats['remaining_emails'] > 0:
        last_sent_time = datetime.fromisoformat(stats['last_sent'])
        next_email_time = last_sent_time + timedelta(days=CONFIG['WAIT_DAYS_BEFORE_NEXT'])
        if datetime.now() < next_email_time:
            remaining = next_email_time - datetime.now()
            print(f"Nächste E-Mail in: {remaining.days}d {remaining.seconds//3600}h {(remaining.seconds//60)%60}m")
        else:
            print("Nächste E-Mail: Bereit zum Senden")
    
    print("="*60 + "\n")

def check_configuration() -> bool:
    """Überprüft die Konfiguration und gibt Warnungen aus."""
    warnings = []
    
    if CONFIG['BREVO_API_KEY'] == 'your_brevo_api_key_here':
        warnings.append("Brevo API-Schlüssel nicht konfiguriert")
    
    if CONFIG['IMAP_EMAIL'] == 'your-email@gmail.com':
        warnings.append("IMAP E-Mail-Adresse nicht konfiguriert")
    
    if CONFIG['SENDER_EMAIL'] == 'your-sender@domain.com':
        warnings.append("Sender E-Mail-Adresse nicht konfiguriert")
    
    if warnings:
        print("\n" + "⚠️ "*3 + " KONFIGURATION ERFORDERLICH " + "⚠️ "*3)
        print("\nBitte konfigurieren Sie folgende Einstellungen in der CONFIG-Sektion:")
        for warning in warnings:
            print(f"  ❌ {warning}")
        print("\n" + "="*60 + "\n")
        return False
    
    return True

def interactive_menu(automation: EmailAutomation) -> None:
    """Interaktives Menü für manuelle Steuerung mit Background-Scheduler."""
    while True:
        print("\n" + "="*60)
        print("E-MAIL-AUTOMATISIERUNG - STEUERUNG (Background-Modus)")
        print("="*60)
        print("1. Status anzeigen")
        print("2. Scheduler-Status anzeigen")
        print("3. Kampagne pausieren")
        print("4. Kampagne fortsetzen")
        print("5. Nächste E-Mail sofort senden")
        print("6. Response-Check sofort ausführen")
        print("7. Background-Scheduler starten")
        print("8. Background-Scheduler stoppen")
        print("9. SDK-Status anzeigen")
        print("10. Kampagne komplett zurücksetzen")
        print("11. Beenden")
        print("-"*60)
        
        # Status-Indikator hinzufügen
        stats = automation.get_campaign_stats()
        status_emoji = "🟢" if stats['scheduler_running'] else "🔴"
        print(f"Aktueller Status: {status_emoji} Scheduler | 📊 {stats['status']} | 📨 {stats['emails_sent']}/{stats['total_emails']}")
        print("-"*60)
        
        choice = input("Wählen Sie eine Option (1-11): ").strip()
        
        if choice == '1':
            print_campaign_status(automation)
        elif choice == '2':
            automation.show_scheduler_status()
        elif choice == '3':
            automation.pause_campaign()
            print("✅ Kampagne pausiert.")
        elif choice == '4':
            automation.resume_campaign()
            print("✅ Kampagne fortgesetzt.")
        elif choice == '5':
            print("📤 Sende nächste E-Mail...")
            automation.send_email_job()
        elif choice == '6':
            print("🔍 Prüfe auf Antworten...")
            automation.check_responses_job()
        elif choice == '7':
            print("🚀 Starte Background-Scheduler...")
            if automation.start_background_scheduler():
                print("✅ Background-Scheduler erfolgreich gestartet!")
                print("💡 Sie können jetzt weitere Befehle eingeben, während der Scheduler läuft.")
            else:
                print("❌ Fehler beim Starten des Schedulers.")
        elif choice == '8':
            print("🛑 Stoppe Background-Scheduler...")
            if automation.stop_background_scheduler():
                print("✅ Background-Scheduler erfolgreich gestoppt!")
            else:
                print("❌ Fehler beim Stoppen des Schedulers.")
        elif choice == '9':
            automation._show_sdk_status()
        elif choice == '10':
            print("⚠️  ACHTUNG: Dies wird die gesamte Kampagne zurücksetzen!")
            print("   - Alle gesendeten E-Mails werden vergessen")
            print("   - Der Zähler wird auf 0 zurückgesetzt")
            print("   - Alle Antworten gehen verloren")
            confirm = input("\nWirklich zurücksetzen? (ja/nein): ").strip().lower()
            if confirm in ['ja', 'j', 'yes', 'y']:
                automation.reset_campaign()
                print("✅ Kampagne wurde komplett zurückgesetzt.")
            else:
                print("❌ Reset abgebrochen.")
        elif choice == '11':
            # Scheduler stoppen falls läuft
            if automation.scheduler_running:
                print("🛑 Stoppe Background-Scheduler...")
                automation.stop_background_scheduler()
            print("👋 Programm beendet.")
            break
        else:
            print("❌ Ungültige Auswahl.")

# =============================================================================
# INSTALLATION HELPER
# =============================================================================

def check_dependencies():
    """Prüft ob alle benötigten Pakete installiert sind."""
    required_packages = {
        'apscheduler': 'APScheduler',
        'brevo_python': 'brevo-python (optional aber empfohlen)',
        'requests': 'requests'
    }
    
    missing = []
    optional_missing = []
    
    for package, name in required_packages.items():
        try:
            __import__(package)
        except ImportError:
            if 'optional' in name:
                optional_missing.append(name)
            else:
                missing.append(name)
    
    if missing or optional_missing:
        print("\n" + "="*60)
        print("PAKET-INSTALLATION ERFORDERLICH")
        print("="*60)
        
        if missing:
            print("\n❌ Fehlende erforderliche Pakete:")
            for pkg in missing:
                print(f"   - {pkg}")
            print("\nInstallieren mit:")
            print("   pip install apscheduler requests")
        
        if optional_missing:
            print("\n⚠️ Fehlende optionale Pakete (empfohlen):")
            for pkg in optional_missing:
                print(f"   - {pkg}")
            print("\nInstallieren mit:")
            print("   pip install brevo-python")
            print("\nHinweis: Ohne brevo-python wird HTTP-Fallback verwendet")
        
        print("="*60 + "\n")
        
        if missing:
            return False
    
    return True

# =============================================================================
# HAUPTFUNKTION
# =============================================================================

def main():
    """Hauptfunktion des Scripts mit Background-Scheduler."""
    print("\n" + "🚀"*20)
    print("\nBREVO E-MAIL-AUTOMATISIERUNG")
    print("Background-Scheduler Version - Non-Blocking!")
    print("\n" + "🚀"*20 + "\n")
    
    # Dependencies prüfen
    if not check_dependencies():
        print("❌ Bitte installieren Sie zuerst die erforderlichen Pakete.")
        return 1
    
    # Logging konfigurieren
    setup_logging()
    logger = logging.getLogger(__name__)
    
    try:
        # Konfiguration prüfen
        config_ok = check_configuration()
        
        # Automatisierung initialisieren
        automation = EmailAutomation()
        
        # Initiale Statistiken anzeigen
        print_campaign_status(automation)
        
        # Timer-Konfiguration anzeigen
        print("SCHEDULER-KONFIGURATION:")
        print(f"📬 Response-Check: alle {CONFIG['EMAIL_CHECK_INTERVAL_MINUTES']} Minuten")
        print(f"📤 E-Mail-Send-Check: alle {CONFIG['EMAIL_SEND_INTERVAL_MINUTES']} Minuten")
        print(f"⏱️ Wartezeit zwischen E-Mails: {CONFIG['WAIT_DAYS_BEFORE_NEXT']} Tage")
        print(f"🔧 Tracking aktiviert: {CONFIG.get('ENABLE_TRACKING', False)}")
        print(f"🔧 Reply-To aktiviert: {CONFIG.get('ENABLE_REPLY_TO', False)}")
        print("💡 Der Scheduler läuft im Hintergrund - Sie können jederzeit Befehle eingeben!\n")
        
        if not config_ok:
            print("⚠️ Bitte konfigurieren Sie die fehlenden Einstellungen")
            print("  und starten Sie das Programm erneut.\n")
            input("Drücken Sie Enter zum Beenden...")
            return 1
        
        # Interaktives Menü starten
        interactive_menu(automation)
        
    except KeyboardInterrupt:
        logger.info("⛔ Programm durch Benutzer unterbrochen")
        print("\n👋 Auf Wiedersehen!")
    except Exception as e:
        logger.error(f"❌ Kritischer Fehler: {e}")
        print(f"\n❌ Kritischer Fehler: {e}")
        return 1
    
    return 0

if __name__ == "__main__":
    exit(main())
