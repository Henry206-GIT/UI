#!/bin/bash
# Installations-Script für BREVO_Kontakte.py Dependencies

echo "======================================================================"
echo "BREVO Kontakt Import - Dependency Installation"
echo "======================================================================"
echo ""

# Prüfe ob Python installiert ist
if ! command -v python3 &> /dev/null; then
    echo "✗ Fehler: Python3 ist nicht installiert!"
    echo "  Bitte installieren Sie Python3 zuerst."
    exit 1
fi

echo "✓ Python3 gefunden: $(python3 --version)"
echo ""

# Prüfe ob pip installiert ist
if ! command -v pip3 &> /dev/null; then
    echo "✗ Fehler: pip3 ist nicht installiert!"
    echo "  Bitte installieren Sie pip3 zuerst."
    exit 1
fi

echo "✓ pip3 gefunden: $(pip3 --version)"
echo ""

# Installiere Requirements
echo "Installiere Python-Pakete..."
echo "----------------------------------------------------------------------"

pip3 install -r requirements.txt

# Prüfe Installation
if [ $? -eq 0 ]; then
    echo ""
    echo "======================================================================"
    echo "✓ Installation erfolgreich abgeschlossen!"
    echo "======================================================================"
    echo ""
    echo "Sie können das Script jetzt ausführen mit:"
    echo "  python3 BREVO_Kontakte.py"
    echo ""
else
    echo ""
    echo "======================================================================"
    echo "✗ Installation fehlgeschlagen!"
    echo "======================================================================"
    echo ""
    exit 1
fi
