#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Multi‑Campaign E‑Mail‑Automatisierung mit Brevo API

Unterstützt mehrere parallele Kampagnen mit zentraler Statusverwaltung,
Scheduler für automatischen Versand und Response‑Check sowie ein
interaktives Menü zum manuellen Steuern.
"""

# -------------------------------------------------
# Imports
# -------------------------------------------------
import csv
import json
import imaplib
import email
import logging
import sys
import os
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.executors.pool import ThreadPoolExecutor
import email.header
import email.utils  # Für robuste Email-Extraktion
import threading  # Für Thread-Safety
import time  # Für Retry-Delays

try:
    from dotenv import load_dotenv
    load_dotenv()  # .env-Datei laden
except ImportError:
    pass  # python-dotenv nicht installiert, fortfahren ohne

# -------------------------------------------------
# UMGEBUNG: TEST vs. PRODUCTION
# -------------------------------------------------
# True = Testdaten aus API_DATA_TEST verwenden
# False = Produktionsdaten aus API_DATA verwenden
USE_TEST_DATA = False

def get_api_data_path():
    """Gibt den API-Daten-Ordner zurück basierend auf USE_TEST_DATA."""
    folder_name = "API_DATA_TEST" if USE_TEST_DATA else "API_DATA"
    return Path(__file__).parent / folder_name

# -------------------------------------------------
# Brevo SDK (PyPI‑Paket heißt `brevo`)
# -------------------------------------------------
try:
    import brevo                     # <-- offizielles SDK
    from brevo.rest import ApiException
    BREVO_SDK_AVAILABLE = True
except ImportError:                  # Fallback zu reinem HTTP‑Call
    BREVO_SDK_AVAILABLE = False

# FIX Problem 21: requests immer importieren (nicht nur im Fallback)
import requests

# -------------------------------------------------
# KONFIGURATION
# -------------------------------------------------
# Konfiguration aus config.json laden (falls vorhanden)
CONFIG_PATH = Path(__file__).with_name("config.json")
raw_cfg = {}
if CONFIG_PATH.is_file():
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        raw_cfg = json.load(f)

# Umgebungsvariablen haben Vorrang vor config.json
# Sensible Daten sollten in .env gespeichert werden
CONFIG = {
    # Brevo API (Umgebungsvariablen haben Vorrang)
    "BREVO_API_KEY": os.getenv("BREVO_API_KEY", raw_cfg.get("BREVO_API_KEY", "")),
    "BREVO_API_URL": os.getenv("BREVO_API_URL", raw_cfg.get("BREVO_API_URL", "https://api.brevo.com/v3/smtp/email")),
    "SENDER_EMAIL": os.getenv("SENDER_EMAIL", raw_cfg.get("SENDER_EMAIL", "")),
    "SENDER_NAME": os.getenv("SENDER_NAME", raw_cfg.get("SENDER_NAME", "")),

    # IMAP Konfiguration
    "IMAP_SERVER": os.getenv("IMAP_SERVER", raw_cfg.get("IMAP_SERVER", "")),
    "IMAP_PORT": int(os.getenv("IMAP_PORT", raw_cfg.get("IMAP_PORT", 993))),
    "IMAP_EMAIL": os.getenv("IMAP_EMAIL", raw_cfg.get("IMAP_EMAIL", "")),
    "IMAP_PASSWORD": os.getenv("IMAP_PASSWORD", raw_cfg.get("IMAP_PASSWORD", "")),
    "IMAP_FOLDER": os.getenv("IMAP_FOLDER", raw_cfg.get("IMAP_FOLDER", "INBOX")),

    # Andere Konfigurationen aus config.json
    "CAMPAIGNS_STATUS_FILE": raw_cfg.get("CAMPAIGNS_STATUS_FILE", "campaigns_status.txt"),
    "WAIT_DAYS_BEFORE_NEXT": raw_cfg.get("WAIT_DAYS_BEFORE_NEXT", 3),
    "EMAIL_CHECK_INTERVAL_MINUTES": raw_cfg.get("EMAIL_CHECK_INTERVAL_MINUTES", 5),
    "EMAIL_SEND_INTERVAL_MINUTES": raw_cfg.get("EMAIL_SEND_INTERVAL_MINUTES", 60),
    "LOG_FILE": raw_cfg.get("LOG_FILE", "email_automation.log"),
    "LOG_LEVEL": raw_cfg.get("LOG_LEVEL", "INFO"),
}

# Log‑Level von String zu Konstanten umwandeln
CONFIG["LOG_LEVEL"] = getattr(
    logging, str(CONFIG["LOG_LEVEL"]).upper(), logging.INFO
)

# -------------------------------------------------
# LOGGING
# -------------------------------------------------
logging.basicConfig(
    level=CONFIG["LOG_LEVEL"],
    format="%(asctime)s - %(levelname)s - %(message)s",
    handlers=[
        logging.FileHandler(CONFIG["LOG_FILE"], encoding="utf-8"),
        logging.StreamHandler(),
    ],
)
log = logging.getLogger(__name__)

# -------------------------------------------------
# HILFSKLASSEN FÜR THREAD-SAFETY UND PERFORMANCE
# -------------------------------------------------
class ConfigManager:
    """Thread-sichere Config-Verwaltung."""

    def __init__(self, base_config: dict):
        self._config = base_config.copy()
        self._lock = threading.RLock()

    def get(self, key: str, default=None):
        """Holt Config-Wert thread-safe."""
        with self._lock:
            return self._config.get(key, default)

    def update(self, key: str, value):
        """Aktualisiert Config-Wert thread-safe und gibt alten Wert zurück."""
        with self._lock:
            old_value = self._config.get(key)
            self._config[key] = value
            return old_value

    def get_all(self) -> dict:
        """Gibt Kopie aller Config-Werte zurück."""
        with self._lock:
            return self._config.copy()


class RetryHandler:
    """Retry-Logik mit Exponential Backoff."""

    def __init__(self, max_attempts=3, base_delay=2.0, max_delay=60.0):
        self.max_attempts = max_attempts
        self.base_delay = base_delay
        self.max_delay = max_delay
        self.logger = logging.getLogger(self.__class__.__name__)

    def execute_with_retry(self, func, *args, **kwargs):
        """Führt Funktion mit Retry-Logik aus."""
        last_exception = None

        for attempt in range(1, self.max_attempts + 1):
            try:
                return func(*args, **kwargs)
            except (ConnectionError, TimeoutError, requests.exceptions.RequestException) as exc:
                last_exception = exc
                if attempt == self.max_attempts:
                    break

                delay = min(self.base_delay * (2 ** (attempt - 1)), self.max_delay)
                self.logger.warning(f"Versuch {attempt}/{self.max_attempts} fehlgeschlagen. Retry in {delay}s...")
                time.sleep(delay)
            except Exception as exc:
                # Bei ApiException prüfen ob Rate Limit
                if BREVO_SDK_AVAILABLE and isinstance(exc, ApiException):
                    if exc.status == 429:  # Rate Limit
                        last_exception = exc
                        if attempt == self.max_attempts:
                            break
                        delay = min(self.base_delay * (2 ** (attempt - 1)), self.max_delay)
                        self.logger.warning(f"Rate Limit erreicht. Retry in {delay}s...")
                        time.sleep(delay)
                    else:
                        # Andere API-Fehler nicht retrien
                        raise
                else:
                    # Unerwartete Fehler nicht retrien
                    raise

        # Alle Versuche fehlgeschlagen
        raise last_exception


class IMAPConnectionManager:
    """Verwaltet persistente IMAP-Verbindung mit Keepalive."""

    def __init__(self, server: str, port: int, email: str, password: str, folder: str):
        self.server = server
        self.port = port
        self.email = email
        self.password = password
        self.folder = folder
        self._connection = None
        self._last_activity = None
        self._keepalive_timeout = timedelta(minutes=5)
        self._lock = threading.RLock()
        self.logger = logging.getLogger(self.__class__.__name__)

    def get_connection(self):
        """Gibt aktive Verbindung zurück, reconnect falls nötig."""
        with self._lock:
            if not self._is_connection_alive():
                self._connect()
            else:
                # Keepalive NOOP
                try:
                    self._connection.noop()
                except:
                    self._connect()

            self._last_activity = datetime.now()
            return self._connection

    def _is_connection_alive(self) -> bool:
        """Prüft ob Verbindung noch aktiv ist."""
        if self._connection is None:
            return False
        if self._last_activity is None:
            return False
        if datetime.now() - self._last_activity > self._keepalive_timeout:
            return False
        try:
            self._connection.noop()
            return True
        except:
            return False

    def _connect(self):
        """Erstellt neue IMAP-Verbindung."""
        try:
            if self._connection:
                try:
                    self._connection.close()
                    self._connection.logout()
                except:
                    pass

            self._connection = imaplib.IMAP4_SSL(self.server, self.port)
            self._connection.login(self.email, self.password)
            self._connection.select(self.folder)
            self._last_activity = datetime.now()
            self.logger.info(f"✅ IMAP-Verbindung hergestellt zu {self.server}")
        except Exception as exc:
            self.logger.error(f"❌ IMAP-Verbindung fehlgeschlagen: {exc}")
            self._connection = None
            raise

    def close(self):
        """Schließt Verbindung sauber."""
        with self._lock:
            if self._connection:
                try:
                    self._connection.close()
                    self._connection.logout()
                except:
                    pass
                finally:
                    self._connection = None
                    self._last_activity = None


# -------------------------------------------------
# BREVO EMAIL SENDER
# -------------------------------------------------
class BrevoEmailSender:
    """E‑Mail‑Versendung über Brevo (SDK‑ oder HTTP‑Fallback)."""

    def __init__(self, config: dict):
        self.config = config
        self.logger = logging.getLogger(self.__class__.__name__)
        self.api_instance = None
        if BREVO_SDK_AVAILABLE:
            self._initialize_sdk()

    # -----------------------------------------------------------------
    def _initialize_sdk(self) -> None:
        """Initialisiert das Brevo‑SDK."""
        try:
            configuration = brevo.Configuration()
            configuration.api_key["api-key"] = self.config["BREVO_API_KEY"]
            self.api_instance = brevo.TransactionalEmailsApi(
                brevo.ApiClient(configuration)
            )
            self.logger.info("✅ Brevo SDK erfolgreich initialisiert")
        except Exception as exc:
            self.logger.error(f"❌ SDK‑Initialisierung schlug fehl: {exc}")

    # -----------------------------------------------------------------
    def send_email(
        self, recipient: str, subject: str, content: str
    ) -> Tuple[bool, Optional[str]]:
        """Wrapper, wählt SDK oder HTTP‑Fallback."""
        if self.api_instance and BREVO_SDK_AVAILABLE:
            return self._send_via_sdk(recipient, subject, content)
        return self._send_via_http(recipient, subject, content)

    # -----------------------------------------------------------------
    def _send_via_sdk(
        self, recipient: str, subject: str, content: str
    ) -> Tuple[bool, Optional[str]]:
        """Versendet E‑Mail über das SDK mit spezifischem Exception-Handling."""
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
            self.logger.info(f"✅ E‑Mail an {recipient} gesendet (ID={message_id})")
            return True, message_id

        except ApiException as exc:
            # FIX Problem 8: Spezifischer Brevo API-Fehler
            if exc.status == 429:
                self.logger.warning(f"⚠️ Rate Limit erreicht für {recipient}")
            elif exc.status >= 500:
                self.logger.error(f"❌ Brevo Server-Fehler {exc.status}")
            else:
                self.logger.error(f"❌ Brevo API-Fehler {exc.status}: {exc.reason}")
            # Fallback zu HTTP
            return self._send_via_http(recipient, subject, content)

        except (ConnectionError, TimeoutError) as exc:
            # FIX Problem 8: Netzwerkfehler spezifisch behandeln
            self.logger.error(f"❌ Netzwerkfehler, wechsele zu HTTP‑Fallback: {exc}")
            return self._send_via_http(recipient, subject, content)

        except Exception as exc:
            # FIX Problem 8: Unerwartete Fehler mit vollem Traceback loggen
            self.logger.exception(f"❌ Unerwarteter SDK‑Fehler: {exc}")
            return self._send_via_http(recipient, subject, content)

    # -----------------------------------------------------------------
    def _send_via_http(
        self, recipient: str, subject: str, content: str
    ) -> Tuple[bool, Optional[str]]:
        """Versendet E‑Mail über die reine HTTP‑REST‑API mit spezifischem Exception-Handling."""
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
                self.logger.info(
                    f"✅ E‑Mail an {recipient} via HTTP gesendet (ID={message_id})"
                )
                return True, message_id

            error_msg = f"HTTP {resp.status_code}: {resp.text}"
            self.logger.error(f"❌ {error_msg}")
            raise Exception(error_msg)

        except requests.exceptions.Timeout as exc:
            self.logger.error(f"❌ HTTP-Timeout: {exc}")
            raise

        except requests.exceptions.ConnectionError as exc:
            self.logger.error(f"❌ HTTP-Verbindungsfehler: {exc}")
            raise

        except requests.exceptions.RequestException as exc:
            self.logger.error(f"❌ HTTP-Request-Fehler: {exc}")
            raise

        except Exception:
            raise


# -------------------------------------------------
# CAMPAIGN – Einzelne Kampagne
# -------------------------------------------------
class Campaign:
    """Repräsentiert eine einzelne E‑Mail‑Kampagne."""

    def __init__(self, index: int, csv_file: str, email_sender: BrevoEmailSender, manager=None, config_manager=None):
        self.index = index
        self.csv_file = csv_file
        # Status-Datei im API_DATA Ordner
        api_data_path = Path(csv_file).parent
        self.status_file = str(api_data_path / f"campaign_status_{index}.json")
        self.email_sender = email_sender
        self.manager = manager  # Referenz zum Manager für Blacklist-Checks
        self.config_manager = config_manager  # NEU: ConfigManager für thread-sichere Config-Zugriffe
        self.logger = logging.getLogger(f"Campaign_{index}")

        # NEU: Thread-Safety Locks
        self._status_lock = threading.RLock()  # Reentrant lock für status_data
        self._csv_lock = threading.RLock()  # Reentrant lock für csv_data

        self.csv_data: List[List[str]] = []
        self.status_data: Dict = {}

        self._load_csv_data()
        self._load_or_create_status()

    # -----------------------------------------------------------------
    def _load_csv_data(self) -> None:
        """Lädt die CSV‑Datei (Spalten: email, subject, content) mit Validierung."""
        try:
            path = Path(self.csv_file)
            if not path.is_file():
                self.logger.error(f"CSV‑Datei nicht gefunden: {self.csv_file}")
                return

            with path.open("r", encoding="utf-8") as fh:
                reader = csv.reader(fh)
                first = next(reader, None)

                # FIX Problem 3: Verbesserte Header-Erkennung
                if first and self._is_header_row(first):
                    pass  # Header überspringen
                elif first:
                    # FIX Problem 3: Validierung vor Hinzufügen
                    if self._validate_csv_row(first):
                        self.csv_data.append(first)
                    else:
                        self.logger.warning(f"⚠️ Ungültige erste Zeile übersprungen: {first}")

                for row in reader:
                    if self._validate_csv_row(row):
                        self.csv_data.append(row)
                    else:
                        self.logger.warning(f"⚠️ Ungültige Zeile übersprungen: {row[:1] if row else 'leer'}")

            self.logger.info(f"{len(self.csv_data)} Empfänger aus CSV geladen")
        except Exception as exc:
            self.logger.error(f"CSV‑Ladefehler: {exc}")

    @staticmethod
    def _is_header_row(row: List[str]) -> bool:
        """Erkennt Header-Zeile robuster."""
        if not row:
            return False
        first_cell = row[0].lower().strip()
        header_patterns = ['email', 'e-mail', 'mail', 'address']
        # Header hat keine @-Zeichen oder enthält typische Begriffe
        return any(pattern in first_cell for pattern in header_patterns) or '@' not in first_cell

    @staticmethod
    def _validate_csv_row(row: List[str]) -> bool:
        """Validiert CSV-Zeile (mindestens 3 Spalten, Email mit @, nicht-leere Felder)."""
        if len(row) < 3:
            return False

        email_addr = row[0].strip()
        subject = row[1].strip()
        content = row[2].strip()

        # Email muss @ enthalten
        if not email_addr or '@' not in email_addr:
            return False

        # Subject und Content nicht leer
        if not subject or not content:
            return False

        return True

    # -----------------------------------------------------------------
    def _load_or_create_status(self) -> None:
        """Liest vorhandene Status‑Datei oder erzeugt eine neue."""
        status_path = Path(self.status_file)
        if status_path.is_file():
            try:
                with status_path.open("r", encoding="utf-8") as fh:
                    self.status_data = json.load(fh)
            except Exception as exc:
                self.logger.error(f"Status‑Ladefehler: {exc}")
                self._create_initial_status()
        else:
            self._create_initial_status()

    # -----------------------------------------------------------------
    def _create_initial_status(self) -> None:
        """Erzeugt den Initial‑Status einer Kampagne."""
        self.status_data = {
            "campaign_index": self.index,
            "csv_file": self.csv_file,
            "status": "not_started",  # Neue Kampagnen starten mit "not_started"
            "current_email": 0,
            "last_sent": None,
            "emails_sent": [],
            "paused_by": None,
        }
        self._save_status()

    # -----------------------------------------------------------------
    def _save_status(self) -> None:
        """Schreibt den aktuellen Status in die JSON‑Datei (thread-safe)."""
        with self._status_lock:
            try:
                with Path(self.status_file).open("w", encoding="utf-8") as fh:
                    json.dump(self.status_data, fh, indent=2, ensure_ascii=False)
            except Exception as exc:
                self.logger.error(f"Status‑Speicherfehler: {exc}")

    # -----------------------------------------------------------------
    def should_send_next(self) -> bool:
        """Prüft, ob die nächste Mail gesendet werden darf (thread-safe)."""
        with self._status_lock:
            self.logger.info(f"🔍 Kampagne {self.index}: Prüfe should_send_next...")

            # FIX Problem 2: Blacklist-Check ZUERST (war vorher unerreichbar)
            if self.status_data["status"] == "blacklisted":
                self.logger.info(f"❌ Kampagne {self.index}: Auf Blacklist")
                return False

            if self.status_data["status"] != "active":
                self.logger.info(f"❌ Kampagne {self.index}: Status nicht aktiv ({self.status_data['status']})")
                return False

            if self.status_data["current_email"] >= len(self.csv_data):
                self.logger.info(f"❌ Kampagne {self.index}: Alle E-Mails gesendet (current={self.status_data['current_email']}, total={len(self.csv_data)})")
                return False

            last_sent = self.status_data.get("last_sent")
            if last_sent:
                last_dt = datetime.fromisoformat(last_sent)
                if self.config_manager:
                    wait_seconds = self.config_manager.get("WAIT_SECONDS_BEFORE_NEXT") or \
                        (self.config_manager.get("WAIT_DAYS_BEFORE_NEXT", 3) * 86400)
                else:
                    wait_seconds = CONFIG.get("WAIT_SECONDS_BEFORE_NEXT") or \
                        (CONFIG.get("WAIT_DAYS_BEFORE_NEXT", 3) * 86400)
                next_allowed = last_dt + timedelta(seconds=wait_seconds)
                now = datetime.now()
                diff_seconds = (next_allowed - now).total_seconds()
                self.logger.info(f"⏱️ Kampagne {self.index}: now={now.isoformat()}, next_allowed={next_allowed.isoformat()}, diff={diff_seconds:.0f}s")
                if now < next_allowed:
                    self.logger.info(f"❌ Kampagne {self.index}: Timer noch nicht abgelaufen ({diff_seconds:.0f}s verbleibend)")
                    return False

            self.logger.info(f"✅ Kampagne {self.index}: Bereit zum Versenden!")
            return True

    # -----------------------------------------------------------------
    def send_next_email(self) -> bool:
        """Versendet die nächste Mail der Kampagne (thread-safe mit Retry-Logik)."""
        with self._status_lock:
            idx = self.status_data["current_email"]
            if idx >= len(self.csv_data):
                return False

            # FIX Problem 3: Sichere Extraktion mit Validierung
            row = self.csv_data[idx]
            if len(row) < 3:
                self.logger.error(f"❌ Ungültige CSV-Zeile {idx}: zu wenig Spalten")
                self.status_data["current_email"] += 1
                self._save_status()
                return False

            email_addr = row[0].strip()
            subject = row[1].strip()
            content = row[2].strip()

            # Prüfe globale Blacklist (wenn Manager verfügbar)
            if self.manager and self.manager.is_email_blacklisted(email_addr):
                self.logger.error(f"⛔ E-Mail {email_addr} ist auf der globalen Blacklist")
                self.pause(f"E-Mail auf Blacklist: {email_addr}")
                self.status_data["pause_reason"] = f"E-Mail auf Blacklist: {email_addr}"
                self._save_status()
                return False

        # FIX Problem 9: Retry-Logik verwenden (außerhalb des Locks für bessere Performance)
        retry_handler = RetryHandler(max_attempts=3)
        try:
            success, msg_id = retry_handler.execute_with_retry(
                self.email_sender.send_email, email_addr, subject, content
            )
        except Exception as exc:
            self.logger.error(f"❌ Versand an {email_addr} fehlgeschlagen: {exc}")
            with self._status_lock:
                self.pause("Versandfehler")
                self.status_data["pause_reason"] = str(exc)
                self._save_status()
            return False

        # Erfolgreicher Versand
        with self._status_lock:
            if success:
                self.status_data["current_email"] += 1
                self.status_data["last_sent"] = datetime.now().isoformat()
                self.status_data["emails_sent"].append(
                    {"email": email_addr, "sent_at": datetime.now().isoformat()}
                )
                self._save_status()
                self.logger.info(
                    f"📨 {idx + 1}/{len(self.csv_data)} an {email_addr} gesendet"
                )
                return True
            else:
                reason = f"Versand an {email_addr} fehlgeschlagen"
                self.logger.error(f"❌ {reason}")
                self.pause(reason)
                self.status_data["pause_reason"] = reason
                self._save_status()
                return False

    # -----------------------------------------------------------------
    def pause(self, paused_by: Optional[str] = None) -> None:
        """Pausiert Kampagne (thread-safe)."""
        with self._status_lock:
            # Berechne verbleibende Zeit und friere sie ein
            last_sent = self.status_data.get("last_sent")
            if last_sent:
                try:
                    last_dt = datetime.fromisoformat(last_sent)
                    if self.config_manager:
                        wait_seconds = self.config_manager.get("WAIT_SECONDS_BEFORE_NEXT") or \
                            (self.config_manager.get("WAIT_DAYS_BEFORE_NEXT", 3) * 86400)
                    else:
                        wait_seconds = CONFIG.get("WAIT_SECONDS_BEFORE_NEXT") or \
                            (CONFIG.get("WAIT_DAYS_BEFORE_NEXT", 3) * 86400)
                    next_allowed = last_dt + timedelta(seconds=wait_seconds)
                    now = datetime.now()
                    time_diff = next_allowed - now
                    frozen_seconds = int(time_diff.total_seconds()) if time_diff.total_seconds() > 0 else 0
                    self.status_data["paused_time_remaining"] = frozen_seconds
                except Exception as e:
                    self.logger.warning(f"Konnte Timer nicht einfrieren: {e}")

            self.status_data["status"] = "paused"
            if paused_by:
                self.status_data["paused_by"] = paused_by
            self._save_status()
            self.logger.info(
                f"⏸️ Kampagne pausiert"
                + (f" durch {paused_by}" if paused_by else "")
            )

    # -----------------------------------------------------------------
    def resume(self) -> None:
        """Setzt Kampagne fort (thread-safe)."""
        with self._status_lock:
            # Wenn Timer eingefroren war, setze last_sent so dass Timer dort weitermacht
            frozen_time = self.status_data.get("paused_time_remaining")
            if frozen_time is not None and frozen_time > 0:
                if self.config_manager:
                    wait_seconds = self.config_manager.get("WAIT_SECONDS_BEFORE_NEXT") or \
                        (self.config_manager.get("WAIT_DAYS_BEFORE_NEXT", 3) * 86400)
                else:
                    wait_seconds = CONFIG.get("WAIT_SECONDS_BEFORE_NEXT") or \
                        (CONFIG.get("WAIT_DAYS_BEFORE_NEXT", 3) * 86400)

                # Berechne last_sent so dass: now + frozen_time = last_sent + wait_seconds
                # => last_sent = now + frozen_time - wait_seconds
                now = datetime.now()
                new_last_sent = now - timedelta(seconds=(wait_seconds - frozen_time))
                self.status_data["last_sent"] = new_last_sent.isoformat()
                self.logger.info(f"⏱️ Timer wird bei {frozen_time}s fortgesetzt")

            self.status_data["status"] = "active"
            self.status_data["paused_by"] = None
            self.status_data.pop("pause_reason", None)
            self.status_data.pop("paused_time_remaining", None)  # Lösche eingefrorenen Wert
            self._save_status()
            self.logger.info("▶️ Kampagne wieder aktiv")

    # -----------------------------------------------------------------
    def blacklist(self) -> None:
        """Setzt Kampagne auf Blacklist (permanent pausiert, thread-safe)."""
        with self._status_lock:
            self.status_data["status"] = "blacklisted"
            if "paused_by" not in self.status_data:
                self.status_data["paused_by"] = "Blacklisted by user"
            self._save_status()

            # Füge alle E-Mails der Kampagne zur globalen Blacklist hinzu
            if self.manager:
                emails = [row[0] for row in self.csv_data if len(row) > 0]
                self.manager.add_emails_to_blacklist(emails)

            self.logger.info("⛔ Kampagne auf Blacklist gesetzt")

    # -----------------------------------------------------------------
    def unblacklist(self) -> None:
        """Entfernt Kampagne von Blacklist (zurück zu not_started, thread-safe)."""
        with self._status_lock:
            self.status_data["status"] = "not_started"
            self.status_data["paused_by"] = None
            self.status_data["pause_reason"] = None
            self.status_data["current_email"] = 0  # Reset
            self._save_status()

            # Entferne alle E-Mails der Kampagne von der globalen Blacklist
            if self.manager:
                emails = [row[0] for row in self.csv_data if len(row) > 0]
                self.manager.remove_emails_from_blacklist(emails)

            self.logger.info("✅ Kampagne von Blacklist entfernt und auf 'not_started' zurückgesetzt")

    # -----------------------------------------------------------------
    def start(self) -> None:
        """Startet eine Kampagne (von not_started oder paused zu active, thread-safe)."""
        with self._status_lock:
            if self.status_data["status"] in ("not_started", "paused"):
                self.status_data["status"] = "active"
                self.status_data["paused_by"] = None
                self.status_data.pop("pause_reason", None)
                self._save_status()
                self.logger.info("▶️ Kampagne gestartet")

    # -----------------------------------------------------------------
    def get_stats(self) -> Dict:
        return {
            "index": self.index,
            "csv_file": self.csv_file,
            "status": self.status_data["status"],
            "total": len(self.csv_data),
            "sent": len(self.status_data["emails_sent"]),
            "remaining": len(self.csv_data) - len(self.status_data["emails_sent"]),
            "paused_by": self.status_data.get("paused_by"),
        }


# -------------------------------------------------
# MULTI‑CAMPAIGN‑MANAGER
# -------------------------------------------------
class MultiCampaignManager:
    """Verwaltet alle Kampagnen und den Scheduler."""

    def __init__(self):
        self.logger = logging.getLogger(self.__class__.__name__)
        self.campaigns: Dict[int, Campaign] = {}

        # NEU: ConfigManager statt globale CONFIG-Manipulation
        self.config_manager = ConfigManager(CONFIG)

        # Globale Blacklist-Datei
        self.blacklist_file = get_api_data_path() / "global_email_blacklist.json"
        self.email_blacklist: set = set()

        # Lade runtime_config und aktualisiere ConfigManager
        self._load_runtime_config()

        # NEU: IMAP Connection Manager für persistente Verbindung
        self.imap_manager = IMAPConnectionManager(
            server=self.config_manager.get("IMAP_SERVER"),
            port=self.config_manager.get("IMAP_PORT"),
            email=self.config_manager.get("IMAP_EMAIL"),
            password=self.config_manager.get("IMAP_PASSWORD"),
            folder=self.config_manager.get("IMAP_FOLDER")
        )

        self.email_sender = BrevoEmailSender(self.config_manager.get_all())
        self.scheduler: Optional[BackgroundScheduler] = None
        self.scheduler_running = False

        self._load_global_blacklist()
        self._load_campaigns()
        self._load_master_status()

        # NEU: Email-to-Campaign Index für O(1) Lookups (Problem 7)
        self._email_to_campaigns_index: Dict[str, List[int]] = {}
        self._email_index_lock = threading.RLock()
        self._rebuild_email_index()

    # -----------------------------------------------------------------
    def _load_runtime_config(self) -> None:
        """Lädt runtime_config.json und aktualisiert ConfigManager (FIX Problem 5)."""
        runtime_config_path = Path(__file__).parent / "runtime_config.json"

        if not runtime_config_path.exists():
            self.logger.info("ℹ️ runtime_config.json nicht gefunden, verwende config.json Werte")
            return

        try:
            with open(runtime_config_path, 'r', encoding='utf-8') as f:
                runtime_config = json.load(f)

            # FIX Problem 5: ConfigManager statt global CONFIG
            for key in ['WAIT_SECONDS_BEFORE_NEXT', 'WAIT_DAYS_BEFORE_NEXT', 'EMAIL_CHECK_INTERVAL_MINUTES', 'EMAIL_SEND_INTERVAL_MINUTES']:
                if key in runtime_config:
                    old_value = self.config_manager.get(key)
                    self.config_manager.update(key, runtime_config[key])
                    if old_value != runtime_config[key]:
                        self.logger.info(f"⚙️ CONFIG überschrieben: {key} = {runtime_config[key]} (war: {old_value})")

        except Exception as exc:
            self.logger.error(f"❌ Fehler beim Laden von runtime_config.json: {exc}")

    # -----------------------------------------------------------------
    def _load_global_blacklist(self) -> None:
        """Lädt die globale E-Mail-Blacklist (optimiert für O(1) lookup)."""
        if not self.blacklist_file.exists():
            self.email_blacklist = set()
            self._save_global_blacklist()
            self.logger.info("📋 Neue globale Blacklist erstellt")
            return

        try:
            with open(self.blacklist_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
                # FIX Problem 6: Als lowercase set speichern für O(1) lookup
                self.email_blacklist = {email.lower() for email in data.get('emails', [])}
            self.logger.info(f"📋 Globale Blacklist geladen: {len(self.email_blacklist)} E-Mails")
        except Exception as exc:
            self.logger.error(f"❌ Fehler beim Laden der Blacklist: {exc}")
            self.email_blacklist = set()

    # -----------------------------------------------------------------
    def _save_global_blacklist(self) -> None:
        """Speichert die globale E-Mail-Blacklist."""
        try:
            data = {
                'emails': sorted(list(self.email_blacklist)),
                'last_updated': datetime.now().isoformat()
            }
            with open(self.blacklist_file, 'w', encoding='utf-8') as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
            self.logger.info(f"💾 Globale Blacklist gespeichert: {len(self.email_blacklist)} E-Mails")
        except Exception as exc:
            self.logger.error(f"❌ Fehler beim Speichern der Blacklist: {exc}")

    # -----------------------------------------------------------------
    def add_emails_to_blacklist(self, emails: List[str]) -> None:
        """Fügt E-Mails zur globalen Blacklist hinzu (lowercase für O(1) lookup)."""
        before = len(self.email_blacklist)
        # FIX Problem 6: Als lowercase hinzufügen
        self.email_blacklist.update(email.lower() for email in emails)
        after = len(self.email_blacklist)
        added = after - before
        self._save_global_blacklist()
        self.logger.info(f"⛔ {added} E-Mail(s) zur Blacklist hinzugefügt")

        # NEU: Index neu aufbauen nach Blacklist-Änderung
        self._rebuild_email_index()

    # -----------------------------------------------------------------
    def remove_emails_from_blacklist(self, emails: List[str]) -> None:
        """Entfernt E-Mails von der globalen Blacklist (lowercase für O(1) lookup)."""
        before = len(self.email_blacklist)
        # FIX Problem 6: Als lowercase entfernen
        self.email_blacklist.difference_update(email.lower() for email in emails)
        after = len(self.email_blacklist)
        removed = before - after
        self._save_global_blacklist()
        self.logger.info(f"✅ {removed} E-Mail(s) von Blacklist entfernt")

        # NEU: Index neu aufbauen nach Blacklist-Änderung
        self._rebuild_email_index()

    # -----------------------------------------------------------------
    def is_email_blacklisted(self, email: str) -> bool:
        """Prüft, ob eine E-Mail auf der globalen Blacklist steht (O(1) lookup)."""
        # FIX Problem 6: Direkter O(1) lookup statt O(n) generator
        return email.lower() in self.email_blacklist

    # -----------------------------------------------------------------
    def _load_campaigns(self) -> None:
        """Lädt jede CSV‑Datei aus dem API_DATA Ordner."""
        api_data_path = get_api_data_path()
        data_env = "TEST" if USE_TEST_DATA else "PRODUCTION"

        if not api_data_path.exists():
            self.logger.warning(f"⚠️ API_DATA Ordner nicht gefunden: {api_data_path}")
            return

        self.logger.info(f"📂 Lade Kampagnen aus {data_env}-Umgebung: {api_data_path}")

        for csv_path in api_data_path.glob("email_campaign_*.csv"):
            try:
                idx = int(csv_path.stem.split("_")[-1])
                # NEU: config_manager übergeben
                self.campaigns[idx] = Campaign(
                    idx, str(csv_path), self.email_sender,
                    manager=self,
                    config_manager=self.config_manager
                )
                self.logger.info(f"📋 Kampagne {idx} aus {csv_path} geladen")
            except ValueError:
                self.logger.warning(f"⚠️ Ungültiger Dateiname: {csv_path}")

    # -----------------------------------------------------------------
    def _rebuild_email_index(self) -> None:
        """Baut Index mapping emails zu campaign indices auf (für O(1) lookup, Problem 7)."""
        with self._email_index_lock:
            self._email_to_campaigns_index.clear()

            for camp_idx, camp in self.campaigns.items():
                with camp._csv_lock:
                    for row in camp.csv_data:
                        if len(row) > 0:
                            email_lower = row[0].lower().strip()
                            if email_lower not in self._email_to_campaigns_index:
                                self._email_to_campaigns_index[email_lower] = []
                            self._email_to_campaigns_index[email_lower].append(camp_idx)

            self.logger.info(f"📊 Email-Index aufgebaut: {len(self._email_to_campaigns_index)} eindeutige E-Mails")

    # -----------------------------------------------------------------
    def _load_master_status(self) -> None:
        """Synchronisiert den internen Zustand mit der Master‑Status‑Datei."""
        status_path = Path(CONFIG["CAMPAIGNS_STATUS_FILE"])
        if not status_path.is_file():
            self.logger.info("Keine Master‑Status‑Datei vorhanden – ignoriert")
            return

        try:
            with status_path.open("r", encoding="utf-8") as fh:
                for raw in fh:
                    line = raw.strip()
                    if not line or line.startswith("#") or "|" not in line:
                        continue

                    parts = [p.strip() for p in line.split("|")]
                    if len(parts) < 2:
                        continue

                    try:
                        idx = int(parts[0])
                        status = parts[1].lower()
                    except ValueError:
                        continue

                    if idx not in self.campaigns:
                        continue

                    camp = self.campaigns[idx]
                    old = camp.status_data["status"]

                    if status == "active" and old == "paused":
                        camp.resume()
                        self.logger.info(f"✅ Kampagne {idx} via Master‑Status aktiviert")
                    elif status == "paused" and old == "active":
                        camp.pause()
                        self.logger.info(f"⏸️ Kampagne {idx} via Master‑Status pausiert")
                    # not_started bleibt immer not_started – kein Override durch Master-Status
        except Exception as exc:
            self.logger.error(f"Master‑Status‑Ladefehler: {exc}")

    # -----------------------------------------------------------------
    def save_master_status(self) -> None:
        """Schreibt den aktuellen Zustand aller Kampagnen in die Master‑Datei."""
        try:
            with Path(CONFIG["CAMPAIGNS_STATUS_FILE"]).open(
                "w", encoding="utf-8"
            ) as fh:
                fh.write("# MASTER CAMPAIGN STATUS\n")
                fh.write(
                    "# Ändern Sie 'paused' zu 'active' und starten Sie den Scheduler (Option 2)\n"
                )
                fh.write("\n")
                fh.write("INDEX | STATUS | PAUSED_BY_EMAIL        | CSV_FILE\n")
                fh.write("-" * 70 + "\n")
                for idx in sorted(self.campaigns):
                    stats = self.campaigns[idx].get_stats()
                    paused = stats["paused_by"] or "-"
                    fh.write(
                        f"{str(idx).ljust(5)} | {stats['status'].ljust(6)} | {paused.ljust(22)} | {stats['csv_file']}\n"
                    )
                fh.write("\n# Statistik:\n")
                active = sum(
                    1
                    for c in self.campaigns.values()
                    if c.status_data["status"] == "active"
                )
                paused = len(self.campaigns) - active
                fh.write(
                    f"# Aktiv: {active} | Pausiert: {paused} | Gesamt: {len(self.campaigns)}\n"
                )
            self.logger.info("💾 Master‑Status erfolgreich gespeichert")
        except Exception as exc:
            self.logger.error(f"Master‑Status‑Speicherfehler: {exc}")

    # -----------------------------------------------------------------
    # ----------  E‑MAIL‑RESPONSE‑CHECK  ----------
    # -----------------------------------------------------------------
    def check_for_responses(self) -> None:
        """
        Durchsucht IMAP-Postfach nach ungelesenen Mails und pausiert betroffene Kampagnen.
        FIX Problem 4, 10, 7: Verwendet Connection Manager und Email-Index für Performance.
        """
        try:
            # FIX Problem 10: Wiederverwendbare Verbindung statt Reconnect
            mail = self.imap_manager.get_connection()

            # Suche ungelesene Mails
            typ, data = mail.search(None, "UNSEEN")

            if not data[0]:
                return

            for num in data[0].split():
                try:
                    typ, msg_data = mail.fetch(num, "(RFC822)")
                    if not msg_data or not msg_data[0]:
                        continue

                    msg = email.message_from_bytes(msg_data[0][1])
                    sender = msg.get("From", "")

                    if not sender:
                        continue

                    sender_addr = self._extract_email(sender)
                    if not sender_addr:
                        continue

                    sender_lower = sender_addr.lower()

                    # FIX Problem 7: O(1) lookup statt O(n×m)
                    with self._email_index_lock:
                        campaign_indices = self._email_to_campaigns_index.get(sender_lower, [])

                    if campaign_indices:
                        for camp_idx in campaign_indices:
                            if camp_idx in self.campaigns:
                                self.campaigns[camp_idx].pause(sender_addr)
                                self.logger.info(
                                    f"📬 Antwort von {sender_addr} → Kampagne {camp_idx} pausiert"
                                )

                        # Master-Status nur einmal nach allen Änderungen speichern
                        self.save_master_status()

                except Exception as exc:
                    self.logger.error(f"❌ Fehler beim Verarbeiten einer Nachricht: {exc}")
                    continue

        except imaplib.IMAP4.error as exc:
            # FIX Problem 8: IMAP-spezifische Fehler
            self.logger.error(f"❌ IMAP-Protokoll-Fehler: {exc}")
            # Connection wird beim nächsten Check neu aufgebaut

        except (ConnectionError, TimeoutError) as exc:
            # FIX Problem 8: Netzwerkfehler spezifisch behandeln
            self.logger.error(f"❌ IMAP-Verbindungsfehler: {exc}")
            # Connection wird beim nächsten Check neu aufgebaut

        except Exception as exc:
            # FIX Problem 8: Unerwartete Fehler mit vollem Traceback loggen
            self.logger.exception(f"❌ Unerwarteter E-Mail-Check-Fehler: {exc}")

    # -----------------------------------------------------------------
    @staticmethod
    def _extract_email(header: str) -> Optional[str]:
        """
        Extrahiert E-Mail-Adresse aus Header mit email.utils.
        FIX Problem 17: Robuster gegen komplexe Header-Formate.
        """
        try:
            # FIX: Verwende email.utils.parseaddr für robustes Parsing
            name, addr = email.utils.parseaddr(header)
            return addr.lower().strip() if addr else None
        except Exception:
            return None

    # -----------------------------------------------------------------
    # ----------  KAMPAGNEN‑VERARBEITUNG ----------
    # -----------------------------------------------------------------
    def process_campaigns(self) -> None:
        """Iteriert über alle Kampagnen und versucht, jeweils die nächste Mail zu senden."""
        self.logger.info(f"📊 Verarbeite {len(self.campaigns)} Kampagne(n)...")
        for camp in self.campaigns.values():
            if camp.should_send_next():
                camp.send_next_email()
        self.save_master_status()

    # -----------------------------------------------------------------
    # ----------  SCHEDULER‑JOBS ----------
    # -----------------------------------------------------------------
    def response_check_job(self) -> None:
        self.logger.info("🔍 Starte Response‑Check")
        self.check_for_responses()

    def send_email_job(self) -> None:
        self.logger.info("📤 Starte E‑Mail‑Versand‑Check")
        self.process_campaigns()

    # -----------------------------------------------------------------
    def start_scheduler(self) -> bool:
        """Startet den APScheduler‑Background‑Scheduler (falls nicht bereits aktiv, FIX Problem 5)."""
        if self.scheduler_running:
            self.logger.warning("Scheduler läuft bereits")
            return False
        try:
            self.scheduler = BackgroundScheduler(
                executors={"default": ThreadPoolExecutor(10)}
            )

            # FIX Problem 5: Verwende ConfigManager statt global CONFIG
            self.scheduler.add_job(
                self.response_check_job,
                "interval",
                minutes=self.config_manager.get("EMAIL_CHECK_INTERVAL_MINUTES"),
                id="response_check",
                replace_existing=True,
            )
            self.scheduler.add_job(
                self.send_email_job,
                "interval",
                minutes=self.config_manager.get("EMAIL_SEND_INTERVAL_MINUTES"),
                id="email_send",
                replace_existing=True,
            )
            self.scheduler.start()
            self.scheduler_running = True
            self.logger.info("🚀 Scheduler gestartet")

            # Starte alle "not_started" Kampagnen automatisch
            for campaign in self.campaigns.values():
                if campaign.status_data["status"] == "not_started":
                    campaign.start()
                    # Setze last_sent auf jetzt, damit der 3-Tage-Timer sofort beginnt
                    # (ohne last_sent wäre die Kampagne sofort sendebereit)
                    campaign.status_data["last_sent"] = datetime.now().isoformat()
                    campaign._save_status()
                    self.logger.info(f"✅ Kampagne {campaign.index} automatisch aktiviert (3-Tage-Timer gestartet)")

            return True
        except Exception as exc:
            self.logger.exception(f"❌ Scheduler‑Start‑Fehler: {exc}")
            return False

    def stop_scheduler(self) -> bool:
        """Stoppt den Scheduler und schließt IMAP-Verbindung (FIX Problem 4)."""
        if not self.scheduler_running or self.scheduler is None:
            self.logger.warning("Scheduler läuft nicht")
            return False
        try:
            # NICHT automatisch pausieren - Kampagnen bleiben aktiv, nur Scheduler stoppt
            # (Timer wird im Frontend eingefroren)

            self.scheduler.shutdown(wait=True)
            self.scheduler_running = False

            # FIX Problem 4: IMAP-Verbindung sauber schließen
            self.imap_manager.close()

            self.logger.info("🛑 Scheduler gestoppt")
            return True
        except Exception as exc:
            self.logger.exception(f"❌ Scheduler‑Stop‑Fehler: {exc}")
            return False

    # -----------------------------------------------------------------
    # ----------  ADMIN‑TOOLS ----------
    # -----------------------------------------------------------------
    def show_all_campaigns(self) -> None:
        print("\n" + "=" * 60)
        print("ALLE KAMPAGNEN")
        print("=" * 60)
        if not self.campaigns:
            print("⚠️ Keine Kampagnen gefunden")
        else:
            for idx in sorted(self.campaigns):
                stats = self.campaigns[idx].get_stats()
                emoji = "🟢" if stats["status"] == "active" else "🔴"
                print(f"\nKampagne {idx}: {emoji} {stats['status'].upper()}")
                print(f"  CSV‑Datei : {stats['csv_file']}")
                print(
                    f"  Fortschritt: {stats['sent']}/{stats['total']} gesendet"
                )
                print(f"  Verbleibend: {stats['remaining']}")
                if stats["paused_by"]:
                    print(f"  Pausiert durch: {stats['paused_by']}")
        print("=" * 60 + "\n")

    def add_campaign(self, csv_file: str) -> bool:
        """Fügt eine neue Kampagne basierend auf einer CSV‑Datei hinzu."""
        try:
            next_idx = 1
            while next_idx in self.campaigns:
                next_idx += 1
            new_camp = Campaign(next_idx, csv_file, self.email_sender, manager=self)
            self.campaigns[next_idx] = new_camp
            self.save_master_status()
            self.logger.info(f"✅ Neue Kampagne {next_idx} hinzugefügt")
            return True
        except Exception as exc:
            self.logger.error(f"❌ Fehler beim Hinzufügen: {exc}")
            return False

    def pause_campaign(self, idx: int, paused_by: Optional[str] = None) -> bool:
        if idx in self.campaigns:
            self.campaigns[idx].pause(paused_by)
            self.save_master_status()
            return True
        return False

    def resume_campaign(self, idx: int) -> bool:
        if idx in self.campaigns:
            self.campaigns[idx].resume()
            self.save_master_status()
            return True
        return False

    def start_campaign(self, idx: int) -> bool:
        """Startet eine Kampagne (von not_started zu active)."""
        if idx in self.campaigns:
            self.campaigns[idx].start()
            self.save_master_status()
            return True
        return False

    def blacklist_campaign(self, idx: int) -> bool:
        """Setzt Kampagne auf Blacklist."""
        if idx in self.campaigns:
            self.campaigns[idx].blacklist()
            self.save_master_status()
            return True
        return False

    def unblacklist_campaign(self, idx: int) -> bool:
        """Entfernt Kampagne von Blacklist."""
        if idx in self.campaigns:
            self.campaigns[idx].unblacklist()
            self.save_master_status()
            return True
        return False

    # -----------------------------------------------------------------
    # ----------  API‑INTEGRATION‑METHODEN  ----------
    # -----------------------------------------------------------------
    def reload_config(self, new_config: Dict) -> None:
        """Lädt Config-Werte neu (z.B. Timer-Werte) über ConfigManager (FIX Problem 5)."""
        for key, value in new_config.items():
            old_value = self.config_manager.get(key)
            if old_value != value:
                self.config_manager.update(key, value)
                self.logger.info(f"⚙️ Config aktualisiert: {key} = {value}")

    def restart_scheduler_with_new_intervals(self) -> bool:
        """Startet Scheduler mit neuen Interval-Werten neu (falls er läuft)."""
        was_running = self.scheduler_running

        if was_running:
            self.stop_scheduler()
            # Kurze Pause um sicherzustellen, dass Scheduler vollständig gestoppt ist
            import time
            time.sleep(0.5)

        if was_running:
            return self.start_scheduler()

        return True

    def get_scheduler_status(self) -> Dict:
        """Gibt den aktuellen Scheduler-Status inkl. Job-Infos zurück."""
        status = {
            "scheduler_running": self.scheduler_running,
            "jobs": []
        }

        if self.scheduler and self.scheduler_running:
            for job in self.scheduler.get_jobs():
                job_info = {
                    "id": job.id,
                    "next_run_time": job.next_run_time.isoformat() if job.next_run_time else None,
                    "trigger": str(job.trigger)
                }
                status["jobs"].append(job_info)

        return status


# -------------------------------------------------
# INTERAKTIVES MENÜ
# -------------------------------------------------
def interactive_menu(manager: MultiCampaignManager) -> None:
    while True:
        print("\n" + "=" * 60)
        print("MULTI‑CAMPAIGN E‑MAIL‑AUTOMATISIERUNG")
        print("=" * 60)
        print("1 – Alle Kampagnen anzeigen")
        print("2 – Scheduler starten")
        print("3 – Scheduler stoppen")
        print("4 – Kampagne pausieren")
        print("5 – Kampagne fortsetzen")
        print("6 – Neue Kampagne hinzufügen")
        print("7 – Response‑Check manuell")
        print("8 – E‑Mail‑Versand manuell")
        print("9 – Master‑Status neu laden")
        print("10 – Beenden")
        print("-" * 60)
        print(
            f"Scheduler: {'🟢 Läuft' if manager.scheduler_running else '🔴 Gestoppt'} | "
            f"Aktive Kampagnen: {sum(1 for c in manager.campaigns.values() if c.status_data['status']=='active')}/{len(manager.campaigns)}"
        )
        print("-" * 60)

        choice = input("Auswahl (1‑10): ").strip()

        if choice == "1":
            manager.show_all_campaigns()
        elif choice == "2":
            if manager.start_scheduler():
                print("✅ Scheduler gestartet")
            else:
                print("❗ Scheduler läuft bereits")
        elif choice == "3":
            if manager.stop_scheduler():
                print("✅ Scheduler gestoppt")
            else:
                print("❗ Scheduler war nicht aktiv")
        elif choice == "4":
            manager.show_all_campaigns()
            try:
                idx = int(input("Kampagnen‑Index zum Pausieren: ").strip())
                if manager.pause_campaign(idx):
                    print(f"✅ Kampagne {idx} pausiert")
                else:
                    print("❗ Kampagne nicht gefunden")
            except ValueError:
                print("❗ Ungültige Eingabe")
        elif choice == "5":
            manager.show_all_campaigns()
            try:
                idx = int(input("Kampagnen‑Index zum Fortsetzen: ").strip())
                if manager.resume_campaign(idx):
                    print(f"✅ Kampagne {idx} fortgesetzt")
                else:
                    print("❗ Kampagne nicht gefunden")
            except ValueError:
                print("❗ Ungültige Eingabe")
        elif choice == "6":
            csv_path = input("Pfad zur CSV‑Datei: ").strip()
            if not Path(csv_path).is_file():
                print("❗ Datei nicht gefunden")
                continue
            if manager.add_campaign(csv_path):
                print("✅ Kampagne hinzugefügt")
            else:
                print("❗ Hinzufügen fehlgeschlagen")
        elif choice == "7":
            print("🔍 Response‑Check wird ausgeführt …")
            manager.check_for_responses()
        elif choice == "8":
            print("📤 Verarbeitung aller aktiven Kampagnen …")
            manager.process_campaigns()
        elif choice == "9":
            print("🔄 Master‑Status wird neu geladen …")
            manager._load_master_status()
            print("✅ Master‑Status aktualisiert")
        elif choice == "10":
            if manager.scheduler_running:
                manager.stop_scheduler()
            print("👋 Auf Wiedersehen!")
            break
        else:
            print("❗ Ungültige Auswahl – bitte 1‑10 eingeben")


# -------------------------------------------------
# HAUPTFUNKTION
# -------------------------------------------------
def main() -> int:
    try:
        manager = MultiCampaignManager()
        if not manager.campaigns:
            print("⚠️ Keine Kampagnen (CSV‑Dateien) gefunden!")
            print("Lege Dateien nach dem Muster `email_campaign_<nr>.csv` im Arbeitsverzeichnis an.")
            return 1

        print(f"📊 {len(manager.campaigns)} Kampagne(n) geladen")
        interactive_menu(manager)
        return 0
    except KeyboardInterrupt:
        print("\n⛔ Abbruch durch Benutzer")
        return 0
    except Exception as exc:
        log.exception(f"Kritischer Fehler: {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main())


# -------------------------------------------------
# EXPORT FÜR FLASK‑INTEGRATION
# -------------------------------------------------
__all__ = ['MultiCampaignManager', 'BrevoEmailSender', 'Campaign', 'CONFIG']
