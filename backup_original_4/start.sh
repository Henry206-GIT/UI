#!/bin/bash

# Localhost_UI Start Script
# Startet das Flask Web-Interface mit virtueller Python-Umgebung

set -e  # Bei Fehler abbrechen

# Farben für Ausgabe
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}   Campaign Monitor Web-Interface${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Ins Script-Verzeichnis wechseln
cd "$(dirname "$0")"

# Virtuelle Umgebung erstellen falls nicht vorhanden
if [ ! -d "venv" ]; then
    echo -e "${YELLOW}📦 Erstelle virtuelle Python-Umgebung...${NC}"
    python3 -m venv venv
    echo -e "${GREEN}✓ Virtuelle Umgebung erstellt${NC}"
    echo ""
fi

# Virtuelle Umgebung aktivieren
echo -e "${BLUE}🔧 Aktiviere virtuelle Umgebung...${NC}"
source venv/bin/activate

# Abhängigkeiten installieren
echo -e "${YELLOW}📥 Installiere Abhängigkeiten...${NC}"
pip install -q --upgrade pip
pip install -q -r requirements.txt
echo -e "${GREEN}✓ Abhängigkeiten installiert${NC}"
echo ""

# Port und Credentials anzeigen
PORT=${PORT:-5001}
DASHBOARD_USER=${DASHBOARD_USER:-admin}
DASHBOARD_PASS=${DASHBOARD_PASS:-changeme123}

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}   Server-Konfiguration${NC}"
echo -e "${GREEN}========================================${NC}"
echo -e "🌐 URL:      ${BLUE}http://localhost:${PORT}${NC}"
echo -e "👤 Benutzer: ${BLUE}${DASHBOARD_USER}${NC}"
echo -e "🔑 Passwort: ${BLUE}${DASHBOARD_PASS}${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "${YELLOW}💡 Tipp: Credentials können über Umgebungsvariablen geändert werden:${NC}"
echo -e "   ${BLUE}DASHBOARD_USER=admin DASHBOARD_PASS=meinpasswort ./start.sh${NC}"
echo ""
echo -e "${YELLOW}⏹️  Zum Beenden: STRG+C${NC}"
echo ""

# Flask App starten
echo -e "${GREEN}🚀 Starte Web-Interface...${NC}"
echo ""

python3 app.py
