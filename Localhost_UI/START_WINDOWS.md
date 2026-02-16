# Windows Start-Anleitung für Localhost_UI

## Voraussetzungen

1. **Python 3.8+** muss installiert sein
   - Download: https://www.python.org/downloads/
   - ✅ Bei Installation: "Add Python to PATH" aktivieren!

2. **PowerShell 5.0+** (bereits in Windows 10/11 enthalten)

## Start-Optionen

### Option 1: PowerShell-Script (Empfohlen)

1. **PowerShell als Administrator öffnen**
2. **Execution Policy anpassen** (einmalig):
   ```powershell
   Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
   ```
3. **In das Projektverzeichnis wechseln**:
   ```powershell
   cd "C:\Pfad\zu\BREVO\Localhost_UI"
   ```
4. **Script starten**:
   ```powershell
   .\start.ps1
   ```

### Option 2: Manueller Start

1. **PowerShell öffnen** (nicht als Administrator nötig)
2. **In das Projektverzeichnis wechseln**:
   ```powershell
   cd "C:\Pfad\zu\BREVO\Localhost_UI"
   ```
3. **Virtuelle Umgebung erstellen** (einmalig):
   ```powershell
   python -m venv venv
   ```
4. **Virtuelle Umgebung aktivieren**:
   ```powershell
   .\venv\Scripts\Activate.ps1
   ```
5. **Dependencies installieren**:
   ```powershell
   pip install -r requirements.txt
   ```
6. **App starten**:
   ```powershell
   python app.py
   ```

### Option 3: Doppelklick auf start.ps1

1. **Rechtsklick auf `start.ps1`**
2. **"Mit PowerShell ausführen"** wählen

⚠️ **Wichtig:** Falls Sie einen Fehler "Ausführung von Skripts ist auf diesem System deaktiviert" erhalten, führen Sie Option 1 Schritt 2 aus.

## Zugriff auf die UI

Nach dem Start öffnen Sie im Browser:
```
http://localhost:5001
```

## Beenden

Drücken Sie in der PowerShell:
```
STRG + C
```

## Troubleshooting

### "python" wird nicht erkannt

**Problem:** Python ist nicht im PATH.

**Lösung:**
1. Python neu installieren mit "Add Python to PATH"
2. ODER: Vollständigen Python-Pfad verwenden:
   ```powershell
   C:\Users\IhrName\AppData\Local\Programs\Python\Python311\python.exe app.py
   ```

### Execution Policy Error

**Problem:** PowerShell-Scripts sind blockiert.

**Lösung:**
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

### Port bereits belegt

**Problem:** Port 5001 wird bereits verwendet.

**Lösung:** Anderen Port verwenden:
```powershell
$env:PORT = "5002"
python app.py
```

### Module nicht gefunden

**Problem:** Dependencies fehlen.

**Lösung:**
```powershell
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Virtuelle Umgebung neu erstellen

Falls Probleme auftreten:
```powershell
# Alte venv löschen
Remove-Item -Recurse -Force venv

# Neu erstellen
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```
