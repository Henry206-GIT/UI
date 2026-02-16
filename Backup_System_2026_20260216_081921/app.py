#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Web-Interface für Multi-Campaign E-Mail-Automatisierung
"""
from flask import Flask, render_template, jsonify, request, Response
import csv
from functools import wraps
from pathlib import Path
import json
from datetime import datetime, timedelta
import os
import sys
import tempfile

# Import des Campaign Managers aus dem Hauptskript
sys.path.insert(0, str(Path(__file__).parent.parent))
from Brevo_Python_SDK_version import MultiCampaignManager, CONFIG, USE_TEST_DATA, get_api_data_path

app = Flask(__name__)

# Globale Manager-Instanz
manager = None

# Authentifizierung deaktiviert für localhost

# -------------------------------------------------
# RUNTIME CONFIG MANAGEMENT
# -------------------------------------------------
RUNTIME_CONFIG_PATH = Path(__file__).parent.parent / "runtime_config.json"

def load_runtime_config():
    """Lädt die runtime_config.json Datei."""
    if not RUNTIME_CONFIG_PATH.exists():
        # Erstelle default config
        default_config = {
            "scheduler_running": False,
            "scheduler_autostart": False,
            "WAIT_DAYS_BEFORE_NEXT": 3,
            "EMAIL_CHECK_INTERVAL_MINUTES": 5,
            "EMAIL_SEND_INTERVAL_MINUTES": 60,
            "last_updated": datetime.now().isoformat()
        }
        save_runtime_config(default_config)
        return default_config

    try:
        with open(RUNTIME_CONFIG_PATH, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        print(f"Fehler beim Laden der Runtime-Config: {e}")
        return {}

def save_runtime_config(config_data):
    """Speichert runtime_config.json atomar (thread-safe)."""
    try:
        # Write to temp file first
        with tempfile.NamedTemporaryFile('w', delete=False,
                                          dir=RUNTIME_CONFIG_PATH.parent,
                                          encoding='utf-8') as tmp:
            json.dump(config_data, tmp, indent=2, ensure_ascii=False)
            tmp_path = tmp.name

        # Atomic rename
        Path(tmp_path).replace(RUNTIME_CONFIG_PATH)
    except Exception as e:
        print(f"Fehler beim Speichern der Runtime-Config: {e}")

def update_runtime_config(updates):
    """Aktualisiert spezifische Werte in runtime_config.json."""
    config = load_runtime_config()
    config.update(updates)
    config['last_updated'] = datetime.now().isoformat()
    save_runtime_config(config)

# -------------------------------------------------
# THEME CONFIGURATION
# -------------------------------------------------
THEME_CONFIG_PATH = Path(__file__).parent.parent / "theme_config.json"

def load_theme_config():
    """Lädt theme_config.json, erstellt Default falls nicht vorhanden."""
    if not THEME_CONFIG_PATH.exists():
        default_theme = {
            "mode": "auto",
            "preset": "default",
            "custom_colors": {},
            "last_updated": datetime.now().isoformat()
        }
        save_theme_config(default_theme)
        return default_theme

    with open(THEME_CONFIG_PATH, 'r', encoding='utf-8') as f:
        return json.load(f)

def save_theme_config(theme_data):
    """Speichert theme_config.json atomar."""
    temp_file = THEME_CONFIG_PATH.with_suffix('.tmp')
    with open(temp_file, 'w', encoding='utf-8') as f:
        json.dump(theme_data, f, indent=2, ensure_ascii=False)
    temp_file.replace(THEME_CONFIG_PATH)

def update_theme_config(updates):
    """Updated spezifische Keys im Theme."""
    config = load_theme_config()
    config.update(updates)
    config['last_updated'] = datetime.now().isoformat()
    save_theme_config(config)
    return config

# -------------------------------------------------
# GLOW CONFIGURATION
# -------------------------------------------------
GLOW_CONFIG_PATH = Path(__file__).parent.parent / "glow_config.json"

def load_glow_config():
    """Lädt glow_config.json, erstellt Default falls nicht vorhanden."""
    if not GLOW_CONFIG_PATH.exists():
        default_glow = {
            "enabled": True,
            "active": {
                "useThemeColor": True,
                "color": "#14b8a6",
                "intensity": 35,
                "blur": 18
            },
            "paused_auto": {
                "useThemeColor": True,
                "color": "#dc2626",
                "intensity": 35,
                "blur": 18
            },
            "paused_manual": {
                "useThemeColor": True,
                "color": "#f59e0b",
                "intensity": 28,
                "blur": 16
            },
            "ui_cards": {
                "useThemeColor": True,
                "color": "#2563eb",
                "intensity": 18,
                "blur": 20
            },
            "header": {
                "useThemeColor": True,
                "color": "#2563eb",
                "intensity": 15,
                "blur": 28
            },
            "last_updated": datetime.now().isoformat()
        }
        save_glow_config(default_glow)
        return default_glow

    with open(GLOW_CONFIG_PATH, 'r', encoding='utf-8') as f:
        return json.load(f)

def save_glow_config(glow_data):
    """Speichert glow_config.json atomar."""
    temp_file = GLOW_CONFIG_PATH.with_suffix('.tmp')
    with open(temp_file, 'w', encoding='utf-8') as f:
        json.dump(glow_data, f, indent=2, ensure_ascii=False)
    temp_file.replace(GLOW_CONFIG_PATH)

def update_glow_config(updates):
    """Updated Glow-Konfiguration."""
    config = load_glow_config()
    config.update(updates)
    config['last_updated'] = datetime.now().isoformat()
    save_glow_config(config)
    return config

# -------------------------------------------------
# MANAGER INITIALIZATION
# -------------------------------------------------
def initialize_manager():
    """Initialisiert den Campaign Manager beim App-Start."""
    global manager
    try:
        manager = MultiCampaignManager()
        print("✅ Campaign Manager initialisiert")

        # Optional: Auto-Start Scheduler
        runtime = load_runtime_config()
        if runtime.get('scheduler_autostart', False):
            manager.start_scheduler()
            print("🚀 Scheduler auto-gestartet")
    except Exception as e:
        print(f"❌ Fehler bei Manager-Initialisierung: {e}")

# Manager beim Import initialisieren
initialize_manager()

# -------------------------------------------------
# HELPER FUNCTIONS
# -------------------------------------------------
def load_campaign_data():
    """Lädt alle Kampagnen-Daten aus API_DATA."""
    campaigns = []

    # API_DATA Pfad (basierend auf USE_TEST_DATA)
    api_data_path = get_api_data_path()

    if not api_data_path.exists():
        return campaigns

    # Suche alle campaign_status_*.json Dateien in API_DATA
    for status_file in sorted(api_data_path.glob('campaign_status_*.json')):
        try:
            with open(status_file, 'r', encoding='utf-8') as f:
                data = json.load(f)

                # Berechne Fortschritt - current_email ist der Index der nächsten zu sendenden Email
                csv_file = data.get('csv_file', '')
                total = 0

                if Path(csv_file).exists():
                    with open(csv_file, 'r', encoding='utf-8') as csv_f:
                        lines = csv_f.readlines()
                        # Prüfe ob erste Zeile Header ist (enthält "@" = Email, dann KEIN Header)
                        has_header = lines and '@' not in lines[0]
                        total = len(lines) - (1 if has_header else 0)

                # Verwende emails_sent Liste statt current_email für korrekte Anzahl
                emails_sent_list = data.get('emails_sent', [])
                sent = len(emails_sent_list) if emails_sent_list else data.get('current_email', 0)
                remaining = total - sent if total > sent else 0
                
                # Letzter Versand formatieren
                last_sent = data.get('last_sent')
                last_sent_formatted = None
                next_send_time = None
                time_remaining_seconds = None

                # Wenn pausiert, verwende eingefrorenen Timer-Wert
                if data.get('status') == 'paused' and 'paused_time_remaining' in data:
                    time_remaining_seconds = data.get('paused_time_remaining')
                    # Formatiere last_sent trotzdem
                    if last_sent:
                        try:
                            dt = datetime.fromisoformat(last_sent)
                            last_sent_formatted = dt.strftime('%d.%m.%Y %H:%M')
                        except:
                            last_sent_formatted = last_sent
                elif last_sent:
                    try:
                        dt = datetime.fromisoformat(last_sent)
                        last_sent_formatted = dt.strftime('%d.%m.%Y %H:%M')

                        # Berechne nächste Versandzeit
                        runtime_config = load_runtime_config()
                        wait_seconds = runtime_config.get('WAIT_SECONDS_BEFORE_NEXT',
                            runtime_config.get('WAIT_DAYS_BEFORE_NEXT', 3) * 86400)
                        next_dt = dt + timedelta(seconds=wait_seconds)
                        next_send_time = next_dt.isoformat()

                        # Berechne verbleibende Zeit in Sekunden
                        now = datetime.now()
                        time_diff = next_dt - now
                        time_remaining_seconds = int(time_diff.total_seconds()) if time_diff.total_seconds() > 0 else 0
                    except:
                        last_sent_formatted = last_sent

                campaigns.append({
                    'index': data.get('campaign_index', 0),
                    'csv_file': data.get('csv_file', 'Unbekannt'),
                    'status': data.get('status', 'unknown'),
                    'total': total,
                    'sent': sent,
                    'remaining': remaining,
                    'progress': int((sent / total * 100)) if total > 0 else 0,
                    'paused_by': data.get('paused_by'),
                    'pause_reason': data.get('pause_reason', ''),
                    'last_sent': last_sent_formatted,
                    'next_send_time': next_send_time,
                    'time_remaining_seconds': time_remaining_seconds
                })
        except Exception as e:
            print(f"Fehler beim Laden von {status_file}: {e}")
    
    return sorted(campaigns, key=lambda x: x['index'])

def get_system_stats():
    """Berechnet Systemstatistiken."""
    campaigns = load_campaign_data()

    active = sum(1 for c in campaigns if c['status'] == 'active')

    # Manuell pausierte Kampagnen
    manual_paused = sum(1 for c in campaigns
                        if c['status'] == 'paused'
                        and c.get('paused_by') == 'Manual pause by user')

    # Auto-pausierte Kampagnen: pausiert aber NICHT manuell durch User
    auto_paused = sum(1 for c in campaigns
                      if c['status'] == 'paused'
                      and c.get('paused_by')
                      and c.get('paused_by') != 'Manual pause by user')

    total_sent = sum(c['sent'] for c in campaigns)
    total_remaining = sum(c['remaining'] for c in campaigns)

    return {
        'total_campaigns': len(campaigns),
        'active': active,
        'manual_paused': manual_paused,
        'auto_paused': auto_paused,
        'total_sent': total_sent,
        'total_remaining': total_remaining
    }

@app.route('/')
def index():
    """Hauptseite."""
    theme_config = load_theme_config()
    return render_template('index.html', theme_config=theme_config)

@app.route('/campaign/<int:campaign_id>')
def campaign_detail_page(campaign_id):
    """Detailseite für eine einzelne Kampagne."""
    theme_config = load_theme_config()
    return render_template('campaign_detail.html', campaign_id=campaign_id, theme_config=theme_config)

@app.route('/api/campaign/<int:campaign_id>/detail')
def campaign_detail_api(campaign_id):
    """Vollständige Kampagnendaten inkl. aller CSV-Einträge mit Status."""
    api_data_path = get_api_data_path()
    status_file = api_data_path / f'campaign_status_{campaign_id}.json'

    if not status_file.exists():
        return jsonify({'error': 'Kampagne nicht gefunden'}), 404

    try:
        with open(status_file, 'r', encoding='utf-8') as f:
            data = json.load(f)

        csv_file_path = data.get('csv_file', '')
        emails_sent_list = data.get('emails_sent', [])
        # Handle both old format (list of strings) and new format (list of dicts)
        if emails_sent_list and isinstance(emails_sent_list[0], dict):
            emails_sent_set = {e['email'].lower().strip() for e in emails_sent_list}
        else:
            emails_sent_set = {e.lower().strip() for e in emails_sent_list}
        current_email_idx = data.get('current_email', 0)

        rows = []
        total = 0
        if Path(csv_file_path).exists():
            with open(csv_file_path, 'r', encoding='utf-8') as f:
                reader = csv.reader(f)
                first_row = next(reader, None)
                # Prüfe ob erste Zeile Header ist (enthält "@" = Email, dann KEIN Header)
                has_header = first_row and '@' not in (first_row[0] if first_row else '')

                # Wenn kein Header, erste Zeile wieder zum Iterator hinzufügen
                import itertools
                rows_to_process = reader if has_header else itertools.chain([first_row], reader)

                for i, row in enumerate(rows_to_process):
                    if not row:
                        continue
                    total += 1
                    email = row[0].strip() if row else ''
                    name = row[1].strip() if len(row) > 1 else ''
                    subject = row[2].strip() if len(row) > 2 else ''
                    # Nur CSV-Index verwenden (emails_sent_set hat Problem mit Duplikaten)
                    is_sent = i < current_email_idx
                    rows.append({
                        'index': i + 1,
                        'email': email,
                        'name': name,
                        'subject': subject,
                        'status': 'sent' if is_sent else 'pending'
                    })

        # Verwende emails_sent Liste für konsistente Anzahl mit Haupt-API
        emails_sent_list_raw = data.get('emails_sent', [])
        sent_count = len(emails_sent_list_raw) if emails_sent_list_raw else data.get('current_email', 0)
        remaining = total - sent_count
        progress = int((sent_count / total * 100)) if total > 0 else 0

        # Nächste Versandzeit berechnen
        last_sent = data.get('last_sent')
        last_sent_formatted = None
        next_send_time = None
        time_remaining_seconds = None

        # Wenn pausiert, verwende eingefrorenen Timer-Wert
        if data.get('status') == 'paused' and 'paused_time_remaining' in data:
            time_remaining_seconds = data.get('paused_time_remaining')
            # Formatiere last_sent trotzdem
            if last_sent:
                try:
                    dt = datetime.fromisoformat(last_sent)
                    last_sent_formatted = dt.strftime('%d.%m.%Y %H:%M')
                except:
                    last_sent_formatted = last_sent
        elif last_sent:
            try:
                dt = datetime.fromisoformat(last_sent)
                last_sent_formatted = dt.strftime('%d.%m.%Y %H:%M')
                runtime_config = load_runtime_config()
                wait_seconds = runtime_config.get('WAIT_SECONDS_BEFORE_NEXT',
                    runtime_config.get('WAIT_DAYS_BEFORE_NEXT', 3) * 86400)
                next_dt = dt + timedelta(seconds=wait_seconds)
                next_send_time = next_dt.isoformat()
                now = datetime.now()
                time_diff = next_dt - now
                time_remaining_seconds = int(time_diff.total_seconds()) if time_diff.total_seconds() > 0 else 0
            except Exception:
                last_sent_formatted = last_sent

        # Scheduler-Status
        runtime_config = load_runtime_config()
        scheduler_running = runtime_config.get('scheduler_running', False)
        if manager:
            scheduler_running = manager.scheduler_running

        return jsonify({
            'campaign_id': campaign_id,
            'csv_file': csv_file_path,
            'csv_filename': Path(csv_file_path).name if csv_file_path else '',
            'status': data.get('status', 'unknown'),
            'current_email': current_email_idx,
            'last_sent': last_sent_formatted,
            'last_sent_raw': last_sent,
            'next_send_time': next_send_time,
            'time_remaining_seconds': time_remaining_seconds,
            'paused_by': data.get('paused_by'),
            'pause_reason': data.get('pause_reason', ''),
            'total': total,
            'sent': sent_count,
            'remaining': remaining,
            'progress': progress,
            'emails': rows,
            'scheduler_running': scheduler_running,
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/campaigns')
def api_campaigns():
    """API-Endpoint für Kampagnen-Daten."""
    global manager
    campaigns = load_campaign_data()
    stats = get_system_stats()

    # Hole nächste Scheduler-Job-Zeit
    next_job_time = None
    next_job_seconds = None
    if manager and manager.scheduler_running and manager.scheduler:
        try:
            job = manager.scheduler.get_job('email_send')
            if job and job.next_run_time:
                next_job_time = job.next_run_time.isoformat()
                # Berechne Sekunden bis zum nächsten Job
                now = datetime.now(job.next_run_time.tzinfo)
                diff = job.next_run_time - now
                next_job_seconds = int(diff.total_seconds()) if diff.total_seconds() > 0 else 0
        except:
            pass

    return jsonify({
        'campaigns': campaigns,
        'stats': stats,
        'scheduler_running': manager.scheduler_running if manager else False,
        'next_job_time': next_job_time,
        'next_job_seconds': next_job_seconds,
        'timestamp': datetime.now().isoformat()
    })

@app.route('/api/stats')
def api_stats():
    """API-Endpoint für Statistiken."""
    return jsonify(get_system_stats())

@app.route('/api/campaign/<int:campaign_id>/toggle', methods=['POST'])
def toggle_campaign(campaign_id):
    """Toggle campaign status between active and paused."""
    global manager
    api_data_path = get_api_data_path()
    status_file = api_data_path / f'campaign_status_{campaign_id}.json'

    if not status_file.exists():
        return jsonify({'error': 'Campaign not found'}), 404

    try:
        # Lade aktuelle Daten
        with open(status_file, 'r', encoding='utf-8') as f:
            data = json.load(f)

        # Toggle Status
        current_status = data.get('status', 'active')
        new_status = 'paused' if current_status == 'active' else 'active'

        # Verwende Manager-Methoden um internen Zustand zu aktualisieren
        if manager:
            if new_status == 'paused':
                success = manager.pause_campaign(campaign_id, 'Manual pause by user')
                if success:
                    # Setze leeren pause_reason für manuelle Pause
                    campaign = manager.campaigns.get(campaign_id)
                    if campaign:
                        campaign.status_data['pause_reason'] = ''
                        campaign._save_status()
            else:
                # Resume statt nur status ändern
                success = manager.resume_campaign(campaign_id)
        else:
            # Fallback wenn Manager nicht verfügbar
            data['status'] = new_status
            if new_status == 'paused' and not data.get('paused_by'):
                data['paused_by'] = 'Manual pause by user'
                data['pause_reason'] = ''
            elif new_status == 'active':
                data.pop('paused_by', None)
                data.pop('pause_reason', None)

            with open(status_file, 'w', encoding='utf-8') as f:
                json.dump(data, f, indent=2, ensure_ascii=False)

        # Lade finalen Status für Response
        with open(status_file, 'r', encoding='utf-8') as f:
            data = json.load(f)

        new_status = data.get('status', 'unknown')

        return jsonify({
            'success': True,
            'campaign_id': campaign_id,
            'new_status': new_status
        })

    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/campaign/<int:campaign_id>/pause-reason', methods=['POST'])
def update_pause_reason(campaign_id):
    """Update the pause reason for a campaign."""
    api_data_path = get_api_data_path()
    status_file = api_data_path / f'campaign_status_{campaign_id}.json'

    if not status_file.exists():
        return jsonify({'error': 'Campaign not found'}), 404

    try:
        # Lade Request-Daten
        request_data = request.get_json()
        reason = request_data.get('reason', '')

        # Lade aktuelle Daten
        with open(status_file, 'r', encoding='utf-8') as f:
            data = json.load(f)

        # Nur updaten wenn Kampagne pausiert ist
        if data.get('status') == 'paused':
            data['pause_reason'] = reason
            data['last_check'] = datetime.now().isoformat()

            # Speichere zurück
            with open(status_file, 'w', encoding='utf-8') as f:
                json.dump(data, f, indent=2, ensure_ascii=False)

            return jsonify({
                'success': True,
                'campaign_id': campaign_id,
                'reason': reason
            })
        else:
            return jsonify({'error': 'Campaign is not paused'}), 400

    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/campaign/<int:campaign_id>/blacklist', methods=['POST'])
def blacklist_campaign(campaign_id):
    """Toggle blacklist status for a campaign."""
    global manager
    if not manager:
        return jsonify({'error': 'Manager not initialized'}), 500

    try:
        # Prüfe ob Kampagne existiert
        if campaign_id not in manager.campaigns:
            return jsonify({'error': 'Campaign not found'}), 404

        campaign = manager.campaigns[campaign_id]
        current_status = campaign.status_data.get('status')

        # Toggle blacklist
        if current_status == 'blacklisted':
            # Entferne von Blacklist
            success = manager.unblacklist_campaign(campaign_id)
            new_status = 'paused'
        else:
            # Nur pausierte Kampagnen können geblacklisted werden
            if current_status not in ['paused']:
                return jsonify({'error': 'Only paused campaigns can be blacklisted'}), 400
            success = manager.blacklist_campaign(campaign_id)
            new_status = 'blacklisted'

        if success:
            return jsonify({
                'success': True,
                'campaign_id': campaign_id,
                'new_status': new_status
            })
        else:
            return jsonify({'error': 'Failed to update blacklist status'}), 500

    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/campaign/<int:campaign_id>/start', methods=['POST'])
def start_campaign_endpoint(campaign_id):
    """Startet eine Kampagne (von not_started/paused zu active).
    Schreibt direkt in JSON (wie toggle_campaign) UND synchronisiert Manager-In-Memory.
    """
    global manager
    api_data_path = get_api_data_path()
    status_file = api_data_path / f'campaign_status_{campaign_id}.json'

    if not status_file.exists():
        return jsonify({'error': 'Kampagne nicht gefunden'}), 404

    try:
        # Direkt aus JSON lesen (Source of Truth für UI)
        with open(status_file, 'r', encoding='utf-8') as f:
            data = json.load(f)

        current_status = data.get('status', 'unknown')
        if current_status in ('not_started', 'paused'):
            # Verwende Manager-Methode für konsistente Zustandsänderung
            if manager:
                if current_status == 'not_started':
                    success = manager.start_campaign(campaign_id)
                else:  # paused
                    success = manager.resume_campaign(campaign_id)

                if not success:
                    return jsonify({'error': 'Kampagne konnte nicht gestartet werden'}), 500
            else:
                # Fallback wenn Manager nicht verfügbar
                data['status'] = 'active'
                data['paused_by'] = None
                data.pop('pause_reason', None)
                with open(status_file, 'w', encoding='utf-8') as f:
                    json.dump(data, f, indent=2, ensure_ascii=False)

            return jsonify({
                'success': True,
                'campaign_id': campaign_id,
                'new_status': 'active',
                'message': 'Kampagne gestartet'
            })
        else:
            return jsonify({'error': f'Kampagne hat Status "{current_status}" und kann nicht gestartet werden'}), 400
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/campaign/<int:campaign_id>/reset', methods=['POST'])
def reset_campaign_endpoint(campaign_id):
    """Setzt eine Kampagne vollständig zurück auf not_started."""
    global manager
    api_data_path = get_api_data_path()
    status_file = api_data_path / f'campaign_status_{campaign_id}.json'

    if not status_file.exists():
        return jsonify({'error': 'Kampagne nicht gefunden'}), 404

    try:
        # JSON lesen
        with open(status_file, 'r', encoding='utf-8') as f:
            data = json.load(f)

        # Vollständiger Reset
        data['status'] = 'not_started'
        data['current_email'] = 0
        data['emails_sent'] = []
        data['responses_received'] = []
        data['paused_by'] = None
        data.pop('pause_reason', None)
        data['last_sent'] = None
        data['last_check'] = datetime.now().isoformat()

        # JSON schreiben
        with open(status_file, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)

        # Manager synchronisieren
        if manager and campaign_id in manager.campaigns:
            camp = manager.campaigns[campaign_id]
            with camp._status_lock:
                camp.status_data['status'] = 'not_started'
                camp.status_data['current_email'] = 0
                camp.status_data['emails_sent'] = []
                camp.status_data['responses_received'] = []
                camp.status_data['paused_by'] = None
                camp.status_data.pop('pause_reason', None)
                camp.status_data['last_sent'] = None
                camp.status_data['last_check'] = datetime.now().isoformat()

        return jsonify({
            'success': True,
            'campaign_id': campaign_id,
            'new_status': 'not_started',
            'message': 'Kampagne erfolgreich zurückgesetzt'
        })

    except Exception as e:
        return jsonify({'error': str(e)}), 500

# -------------------------------------------------
# NEUE API-ENDPOINTS FÜR SCRIPT-STEUERUNG
# -------------------------------------------------

@app.route('/api/scheduler/start', methods=['POST'])
def start_scheduler():
    """Startet den Scheduler."""
    global manager
    try:
        if manager.start_scheduler():
            update_runtime_config({'scheduler_running': True})
            return jsonify({
                'success': True,
                'scheduler_running': True,
                'message': 'Scheduler gestartet'
            })
        else:
            return jsonify({
                'success': False,
                'message': 'Scheduler läuft bereits'
            })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/scheduler/stop', methods=['POST'])
def stop_scheduler():
    """Stoppt den Scheduler."""
    global manager
    try:
        if manager.stop_scheduler():
            update_runtime_config({'scheduler_running': False})
            return jsonify({
                'success': True,
                'scheduler_running': False,
                'message': 'Scheduler gestoppt'
            })
        else:
            return jsonify({
                'success': False,
                'message': 'Scheduler läuft nicht'
            })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/scheduler/status')
def scheduler_status():
    """Gibt den aktuellen Scheduler-Status zurück."""
    global manager
    try:
        status = manager.get_scheduler_status()
        return jsonify(status)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/actions/check-responses', methods=['POST'])
def manual_check_responses():
    """Führt einen manuellen Response-Check durch."""
    global manager
    try:
        manager.check_for_responses()
        return jsonify({
            'success': True,
            'message': 'Response-Check durchgeführt'
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/actions/send-emails', methods=['POST'])
def manual_send_emails():
    """Führt einen manuellen E-Mail-Versand durch."""
    global manager
    try:
        # Count emails before
        emails_before = sum(len(c.status_data.get('emails_sent', []))
                           for c in manager.campaigns.values())

        manager.process_campaigns()

        # Count emails after
        emails_after = sum(len(c.status_data.get('emails_sent', []))
                          for c in manager.campaigns.values())

        emails_sent = emails_after - emails_before

        return jsonify({
            'success': True,
            'message': 'E-Mail-Versand durchgeführt',
            'emails_sent': emails_sent
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/campaign/add', methods=['POST'])
def add_campaign():
    """Fügt eine neue Kampagne hinzu."""
    global manager
    try:
        data = request.get_json()
        csv_file = data.get('csv_file', '')

        # Validate CSV file
        csv_path = Path(csv_file)
        if not csv_path.is_file():
            return jsonify({'error': 'CSV-Datei nicht gefunden'}), 404

        if csv_path.suffix.lower() != '.csv':
            return jsonify({'error': 'Datei muss eine CSV-Datei sein'}), 400

        # Add campaign
        if manager.add_campaign(str(csv_path)):
            # Get the new campaign ID (highest ID)
            new_id = max(manager.campaigns.keys()) if manager.campaigns else 0
            return jsonify({
                'success': True,
                'campaign_id': new_id,
                'message': f'Kampagne {new_id} hinzugefügt'
            })
        else:
            return jsonify({'error': 'Fehler beim Hinzufügen der Kampagne'}), 500

    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/config')
def get_config():
    """Gibt die aktuelle Konfiguration zurück."""
    global manager
    try:
        runtime_config = load_runtime_config()

        # FIX: Verwende ConfigManager statt globale CONFIG für konsistente Werte
        def _get_wait_seconds(cfg_primary, cfg_fallback):
            if 'WAIT_SECONDS_BEFORE_NEXT' in cfg_primary:
                return cfg_primary['WAIT_SECONDS_BEFORE_NEXT']
            if 'WAIT_SECONDS_BEFORE_NEXT' in cfg_fallback:
                return cfg_fallback['WAIT_SECONDS_BEFORE_NEXT']
            days = cfg_primary.get('WAIT_DAYS_BEFORE_NEXT', cfg_fallback.get('WAIT_DAYS_BEFORE_NEXT', 3))
            return int(days) * 86400

        if manager and manager.config_manager:
            mgr_cfg = manager.config_manager.get_all()
            return jsonify({
                'WAIT_SECONDS_BEFORE_NEXT': _get_wait_seconds(runtime_config, mgr_cfg),
                'EMAIL_CHECK_INTERVAL_MINUTES': runtime_config.get('EMAIL_CHECK_INTERVAL_MINUTES', mgr_cfg.get('EMAIL_CHECK_INTERVAL_MINUTES', 5)),
                'EMAIL_SEND_INTERVAL_MINUTES': runtime_config.get('EMAIL_SEND_INTERVAL_MINUTES', mgr_cfg.get('EMAIL_SEND_INTERVAL_MINUTES', 60)),
                'scheduler_autostart': runtime_config.get('scheduler_autostart', False)
            })
        else:
            return jsonify({
                'WAIT_SECONDS_BEFORE_NEXT': _get_wait_seconds(runtime_config, CONFIG),
                'EMAIL_CHECK_INTERVAL_MINUTES': runtime_config.get('EMAIL_CHECK_INTERVAL_MINUTES', CONFIG.get('EMAIL_CHECK_INTERVAL_MINUTES', 5)),
                'EMAIL_SEND_INTERVAL_MINUTES': runtime_config.get('EMAIL_SEND_INTERVAL_MINUTES', CONFIG.get('EMAIL_SEND_INTERVAL_MINUTES', 60)),
                'scheduler_autostart': runtime_config.get('scheduler_autostart', False)
            })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/config/update', methods=['POST'])
def update_config():
    """Aktualisiert die Konfiguration und startet Scheduler ggf. neu."""
    global manager
    try:
        data = request.get_json()

        # Validate input
        allowed_keys = ['WAIT_SECONDS_BEFORE_NEXT', 'WAIT_DAYS_BEFORE_NEXT',
                        'EMAIL_CHECK_INTERVAL_MINUTES', 'EMAIL_SEND_INTERVAL_MINUTES',
                        'scheduler_autostart']

        updates = {}
        for key in allowed_keys:
            if key in data:
                if key != 'scheduler_autostart':
                    updates[key] = int(data[key])
                else:
                    updates[key] = bool(data[key])

        if not updates:
            return jsonify({'error': 'Keine gültigen Config-Keys'}), 400

        # Update runtime config
        update_runtime_config(updates)

        # Reload config in manager
        manager.reload_config(updates)

        # Restart scheduler if it's running and intervals changed
        scheduler_restarted = False
        if manager.scheduler_running and any(k in updates for k in
            ['EMAIL_CHECK_INTERVAL_MINUTES', 'EMAIL_SEND_INTERVAL_MINUTES']):
            manager.restart_scheduler_with_new_intervals()
            scheduler_restarted = True

        return jsonify({
            'success': True,
            'message': 'Konfiguration aktualisiert',
            'scheduler_restarted': scheduler_restarted,
            'updated_keys': list(updates.keys())
        })

    except Exception as e:
        return jsonify({'error': str(e)}), 500

# -------------------------------------------------
# THEME CUSTOMIZATION API
# -------------------------------------------------

@app.route('/api/glow')
def get_glow():
    """Gibt aktuelle Glow-Konfiguration zurück."""
    return jsonify(load_glow_config())

@app.route('/api/glow/update', methods=['POST'])
def update_glow():
    """Updated Glow-Konfiguration."""
    try:
        data = request.get_json()

        # Validierung
        if 'enabled' in data and not isinstance(data['enabled'], bool):
            return jsonify({'error': 'Invalid enabled value'}), 400

        # Update
        updated_config = update_glow_config(data)

        return jsonify({
            'success': True,
            'glow': updated_config
        })

    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/theme')
def get_theme():
    """Gibt aktuelle Theme-Konfiguration zurück."""
    return jsonify(load_theme_config())

@app.route('/api/theme/update', methods=['POST'])
def update_theme():
    """Updated Theme-Konfiguration."""
    try:
        data = request.get_json()

        # AUTO-BACKUP beim ersten HSL-Save (format_version 2.0)
        if 'format_version' in data and data['format_version'] == '2.0':
            backup_path = THEME_CONFIG_PATH.with_suffix('.backup.json')
            if not backup_path.exists() and THEME_CONFIG_PATH.exists():
                import shutil
                shutil.copy2(THEME_CONFIG_PATH, backup_path)
                print(f"✅ Backup erstellt: {backup_path}")

        # Validierung
        if 'mode' in data and data['mode'] not in ['auto', 'light', 'dark']:
            return jsonify({'error': 'Invalid mode'}), 400

        if 'preset' in data and data['preset'] not in ['default', 'ocean', 'forest', 'sunset', 'purple', 'amber', 'custom']:
            return jsonify({'error': 'Invalid preset'}), 400

        # Update
        updated_config = update_theme_config(data)

        return jsonify({
            'success': True,
            'theme': updated_config
        })

    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    port = int(os.getenv('PORT', 5001))
    print(f"🌐 Web-Interface gestartet auf Port {port}")
    print("📊 Drücke STRG+C zum Beenden")
    
    # Production-ready Settings
    app.run(
        debug=False,  # In Production auf False!
        host='0.0.0.0',
        port=port
    )
