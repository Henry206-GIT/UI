Katra.Tech112!
Lukas.Kalnik@inventied.com


# CSV-Format für das Brevo-Script

## Minimale Anforderung:

Die CSV-Datei **muss mindestens eine Spalte mit dem Namen `EMAIL` haben**:

```csv
EMAIL
max@beispiel.de
anna@test.de
peter@firma.com
```

---

## Empfohlenes Format mit zusätzlichen Feldern:

```csv
EMAIL,FIRSTNAME,LASTNAME,COMPANY
max@beispiel.de,Max,Mustermann,Tech GmbH
anna@test.de,Anna,Schmidt,Design AG
peter@firma.com,Peter,Mueller,
```

---

## Wichtige Regeln:

### ✅ **Erste Zeile = Spaltennamen**
- Die erste Zeile enthält die Feldnamen (Header)
- `EMAIL` ist **Pflicht** (Großschreibung beachten!)

### ✅ **Alle weiteren Felder werden automatisch übernommen**
- Jede Spalte wird als Brevo-Attribut gespeichert
- Sie können beliebig viele Spalten hinzufügen:

```csv
EMAIL,FIRSTNAME,LASTNAME,PHONE,COMPANY,CITY,BIRTHDAY
```

### ✅ **Trennzeichen: Komma (,)**
- Standard CSV-Format mit Komma als Trennzeichen

### ✅ **Leere Felder sind erlaubt**
```csv
EMAIL,FIRSTNAME,LASTNAME
max@beispiel.de,Max,Mustermann
anna@test.de,,Schmidt
peter@firma.com,Peter,
```

### ✅ **UTF-8 Encoding**
- Umlaute (ä, ö, ü) funktionieren problemlos
- In Excel: "Speichern unter" → Format: **CSV UTF-8**

---

## Beispiele für gültige CSV-Dateien:

### **Einfach:**
```csv
EMAIL
max@beispiel.de
anna@test.de
```

### **Mit Namen:**
```csv
EMAIL,FIRSTNAME,LASTNAME
max@beispiel.de,Max,Mustermann
anna@test.de,Anna,Schmidt
```

### **Vollständig:**
```csv
EMAIL,FIRSTNAME,LASTNAME,PHONE,COMPANY,NEWSLETTER
max@beispiel.de,Max,Mustermann,+49123456,Tech GmbH,true
anna@test.de,Anna,Schmidt,+49987654,Design AG,true
```

---

## ⚠️ Häufige Fehler:

### ❌ **Keine EMAIL-Spalte**
```csv
E-Mail,Name
max@beispiel.de,Max
```
→ **Falsch!** Muss `EMAIL` heißen

### ❌ **Kein Header**
```csv
max@beispiel.
anna@test.de
```
→ **Falsch!** Erste Zeile muss Spaltennamen enthalten

### ❌ **Falsches Encoding**
- Excel speichert oft in "CSV (MS-DOS)" → Umlaute kaputt
- **Lösung:** "CSV UTF-8" wählen

---

## Excel → CSV richtig speichern:

1. **Datei → Speichern unter**
2. **Dateityp:** "CSV UTF-8 (durch Trennzeichen getrennt) (*.csv)"
3. **Speichern**

Fertig! 🎉
