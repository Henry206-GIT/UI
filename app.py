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
DASHBOARD_PASS = os.getenv('DASHBOARD_PASS', 'changeme123')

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
                
                # Berechne Fortschritt
                total = data.get('current_email', 0) + (len(data.get('emails_sent', [])) - data.get('current_email', 0))
                if total == 0:
                    # Versuche CSV zu lesen um Total zu bekommen
                    csv_file = data.get('csv_file', '')
                    if Path(csv_file).exists():
                        with open(csv_file, 'r', encoding='utf-8') as csv_f:
                            total = sum(1 for line in csv_f) - 1  # -1 für Header
                
                sent = len(data.get('emails_sent', []))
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
                    'last_sent': last_sent_formatted
                })
        except Exception as e:
            print(f"Fehler beim Laden von {status_file}: {e}")
    
    return sorted(campaigns, key=lambda x: x['index'])

def get_system_stats():
    """Berechnet Systemstatistiken."""
    campaigns = load_campaign_data()
    
    active = sum(1 for c in campaigns if c['status'] == 'active')
    paused = sum(1 for c in campaigns if c['status'] == 'paused')
    total_sent = sum(c['sent'] for c in campaigns)
    total_remaining = sum(c['remaining'] for c in campaigns)
    
    return {
        'total_campaigns': len(campaigns),
        'active': active,
        'paused': paused,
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
