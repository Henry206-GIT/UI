#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Web-Interface für Multi-Campaign E-Mail-Automatisierung
"""
from flask import Flask, render_template, jsonify, request, Response
from functools import wraps
from pathlib import Path
import json
from datetime import datetime
import os

app = Flask(__name__)

# Umgebungsvariablen für Credentials
DASHBOARD_USER = os.getenv('DASHBOARD_USER', 'admin')
DASHBOARD_PASS = os.getenv('DASHBOARD_PASS', '123')

def check_auth(username, password):
    """Prüft Benutzername und Passwort."""
    return username == DASHBOARD_USER and password == DASHBOARD_PASS

def authenticate():
    """Fordert Authentifizierung an."""
    return Response(
        'Login erforderlich', 401,
        {'WWW-Authenticate': 'Basic realm="Login Required"'}
    )

def requires_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth = request.authorization
        if not auth or not check_auth(auth.username, auth.password):
            return authenticate()
        return f(*args, **kwargs)
    return decorated

def load_campaign_data():
    """Lädt alle Kampagnen-Daten."""
    campaigns = []

    # Suche alle campaign_status_*.json Dateien
    for status_file in sorted(Path('.').glob('campaign_status_*.json')):
        try:
            with open(status_file, 'r', encoding='utf-8') as f:
                data = json.load(f)

                # Berechne Fortschritt - current_email ist der Index der nächsten zu sendenden Email
                csv_file = data.get('csv_file', '')
                total = 0

                if Path(csv_file).exists():
                    with open(csv_file, 'r', encoding='utf-8') as csv_f:
                        total = sum(1 for line in csv_f) - 1  # -1 für Header

                sent = data.get('current_email', 0)  # current_email ist die Anzahl gesendeter E-Mails
                remaining = total - sent if total > sent else 0
                
                # Letzter Versand formatieren
                last_sent = data.get('last_sent')
                last_sent_formatted = None
                if last_sent:
                    try:
                        dt = datetime.fromisoformat(last_sent)
                        last_sent_formatted = dt.strftime('%d.%m.%Y %H:%M')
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
                    'last_sent': last_sent_formatted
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
@requires_auth
def index():
    """Hauptseite."""
    return render_template('index.html')

@app.route('/api/campaigns')
@requires_auth
def api_campaigns():
    """API-Endpoint für Kampagnen-Daten."""
    campaigns = load_campaign_data()
    stats = get_system_stats()
    
    return jsonify({
        'campaigns': campaigns,
        'stats': stats,
        'timestamp': datetime.now().isoformat()
    })

@app.route('/api/stats')
@requires_auth
def api_stats():
    """API-Endpoint für Statistiken."""
    return jsonify(get_system_stats())

@app.route('/api/campaign/<int:campaign_id>/toggle', methods=['POST'])
@requires_auth
def toggle_campaign(campaign_id):
    """Toggle campaign status between active and paused."""
    status_file = Path(f'campaign_status_{campaign_id}.json')

    if not status_file.exists():
        return jsonify({'error': 'Campaign not found'}), 404

    try:
        # Lade aktuelle Daten
        with open(status_file, 'r', encoding='utf-8') as f:
            data = json.load(f)

        # Toggle Status
        current_status = data.get('status', 'active')
        new_status = 'paused' if current_status == 'active' else 'active'
        data['status'] = new_status

        # Wenn manuell pausiert, füge Markierung hinzu
        if new_status == 'paused' and not data.get('paused_by'):
            data['paused_by'] = 'Manual pause by user'
            data['pause_reason'] = ''  # Leerer Grund initial
        elif new_status == 'active':
            # Entferne paused_by und pause_reason wenn wieder aktiviert
            data.pop('paused_by', None)
            data.pop('pause_reason', None)

        # Update last_check timestamp
        data['last_check'] = datetime.now().isoformat()

        # Speichere zurück
        with open(status_file, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)

        return jsonify({
            'success': True,
            'campaign_id': campaign_id,
            'new_status': new_status
        })

    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/campaign/<int:campaign_id>/pause-reason', methods=['POST'])
@requires_auth
def update_pause_reason(campaign_id):
    """Update the pause reason for a campaign."""
    status_file = Path(f'campaign_status_{campaign_id}.json')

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

if __name__ == '__main__':
    port = int(os.getenv('PORT', 5001))
    print(f"🌐 Web-Interface gestartet auf Port {port}")
    print(f"👤 Login: {DASHBOARD_USER}")
    print("📊 Drücke STRG+C zum Beenden")
    
    # Production-ready Settings
    app.run(
        debug=False,  # In Production auf False!
        host='0.0.0.0',
        port=port
    )
