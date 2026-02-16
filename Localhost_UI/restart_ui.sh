#!/bin/bash

# Auto-Restart Script für Brevo UI
# Startet die UI neu bei Crash

set -e

# Farben für Ausgabe
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Konfiguration
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
LOG_FILE="/root/brevo_ui_restart.log"
RESTART_DELAY=5  # Sekunden Wartezeit nach Crash
MAX_FAST_RESTARTS=5  # Max Restarts innerhalb von FAST_RESTART_WINDOW
FAST_RESTART_WINDOW=60  # Sekunden

# Restart-Counter
restart_count=0
restart_timestamps=()

log_message() {
    echo -e "${BLUE}[$(date '+%Y-%m-%d %H:%M:%S')]${NC} $1" | tee -a "$LOG_FILE"
}

log_error() {
    echo -e "${RED}[$(date '+%Y-%m-%d %H:%M:%S')] ERROR:${NC} $1" | tee -a "$LOG_FILE"
}

log_success() {
    echo -e "${GREEN}[$(date '+%Y-%m-%d %H:%M:%S')]${NC} $1" | tee -a "$LOG_FILE"
}

log_warning() {
    echo -e "${YELLOW}[$(date '+%Y-%m-%d %H:%M:%S')] WARNING:${NC} $1" | tee -a "$LOG_FILE"
}

check_fast_restarts() {
    local now=$(date +%s)
    local cutoff=$((now - FAST_RESTART_WINDOW))

    # Entferne alte Timestamps
    local new_timestamps=()
    for ts in "${restart_timestamps[@]}"; do
        if [ "$ts" -gt "$cutoff" ]; then
            new_timestamps+=("$ts")
        fi
    done
    restart_timestamps=("${new_timestamps[@]}")

    # Prüfe Anzahl der Restarts
    if [ ${#restart_timestamps[@]} -ge $MAX_FAST_RESTARTS ]; then
        log_error "Zu viele Restarts (${#restart_timestamps[@]}) innerhalb von ${FAST_RESTART_WINDOW}s!"
        log_error "Möglicherweise ein schwerwiegender Fehler. Warte 60 Sekunden..."
        sleep 60
        restart_timestamps=()
    fi
}

# Ins Script-Verzeichnis wechseln
cd "$SCRIPT_DIR"

log_success "========================================="
log_success "   Brevo UI Auto-Restart Script"
log_success "========================================="
log_message "Script-Verzeichnis: $SCRIPT_DIR"
log_message "Restart-Verzögerung: ${RESTART_DELAY}s"
log_message "Max Fast-Restarts: ${MAX_FAST_RESTARTS}/${FAST_RESTART_WINDOW}s"
log_success "========================================="

# Prüfe ob venv existiert
if [ ! -d "venv" ]; then
    log_error "Virtuelle Umgebung nicht gefunden!"
    log_message "Erstelle virtuelle Umgebung..."
    python3 -m venv venv
    source venv/bin/activate
    pip install -q -r requirements.txt
    pip install -q flask
    log_success "Virtuelle Umgebung erstellt"
else
    log_message "Virtuelle Umgebung gefunden"
fi

# Aktiviere venv
source venv/bin/activate

# Hauptschleife
while true; do
    restart_count=$((restart_count + 1))

    if [ $restart_count -eq 1 ]; then
        log_success "Starte UI (Erster Start)..."
    else
        log_warning "Starte UI (Restart #$((restart_count - 1)))..."
        check_fast_restarts
        restart_timestamps+=($(date +%s))
    fi

    # Starte die UI
    python3 app.py

    # Wenn wir hier ankommen, ist die UI abgestürzt
    exit_code=$?
    log_error "UI beendet mit Exit-Code: $exit_code"

    if [ $restart_count -gt 1 ]; then
        log_warning "Warte ${RESTART_DELAY} Sekunden vor Restart..."
        sleep $RESTART_DELAY
    fi
done
