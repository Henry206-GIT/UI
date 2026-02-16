# Localhost_UI Start Script (PowerShell)
# Startet das Flask Web-Interface mit virtueller Python-Umgebung

# Fehlerbehandlung
$ErrorActionPreference = "Stop"

# Farben für Ausgabe
function Write-ColorOutput($ForegroundColor) {
    $fc = $host.UI.RawUI.ForegroundColor
    $host.UI.RawUI.ForegroundColor = $ForegroundColor
    if ($args) {
        Write-Output $args
    }
    $host.UI.RawUI.ForegroundColor = $fc
}

Write-ColorOutput Cyan "========================================"
Write-ColorOutput Cyan "   Campaign Monitor Web-Interface"
Write-ColorOutput Cyan "========================================"
Write-Output ""

# Ins Script-Verzeichnis wechseln
$scriptPath = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptPath

# Virtuelle Umgebung erstellen falls nicht vorhanden
if (-not (Test-Path "venv")) {
    Write-ColorOutput Yellow "📦 Erstelle virtuelle Python-Umgebung..."
    python -m venv venv
    Write-ColorOutput Green "✓ Virtuelle Umgebung erstellt"
    Write-Output ""
}

# Virtuelle Umgebung aktivieren
Write-ColorOutput Cyan "🔧 Aktiviere virtuelle Umgebung..."
& ".\venv\Scripts\Activate.ps1"

# Abhängigkeiten installieren
Write-ColorOutput Yellow "📥 Installiere Abhängigkeiten..."
python -m pip install -q --upgrade pip
pip install -q -r requirements.txt
Write-ColorOutput Green "✓ Abhängigkeiten installiert"
Write-Output ""

# Port konfigurieren
if (-not $env:PORT) {
    $env:PORT = "5001"
}

Write-ColorOutput Green "========================================"
Write-ColorOutput Green "   Server-Konfiguration"
Write-ColorOutput Green "========================================"
Write-Output "🌐 URL:      http://localhost:$env:PORT"
Write-ColorOutput Green "========================================"
Write-Output ""
Write-ColorOutput Yellow "⏹️  Zum Beenden: STRG+C"
Write-Output ""

# Flask App starten
Write-ColorOutput Green "🚀 Starte Web-Interface..."
Write-Output ""

python app.py
