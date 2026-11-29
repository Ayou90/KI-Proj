# KI-Proj – Studienplaner

Ein Dashboard für Planung und Zeitorganisation im Studium. Es läuft komplett im Browser, ohne Installation und ohne Server.

## Funktionen

- **Überblick:** offene und überfällige Aufgaben, Lernzeit der Woche, Countdown zur nächsten Prüfung
- **Heute:** heutige Veranstaltungen und fällige Aufgaben
- **Aufgaben:** mit Kurs, Fälligkeitsdatum und Priorität, filterbar nach offen/erledigt
- **Fokus-Timer (Pomodoro):** 25 min Fokus, 5 min Pause, nach 4 Runden 15 min; die Lernzeit wird automatisch dem gewählten Kurs gutgeschrieben
- **Lernzeit:** Wochenziel mit Fortschritt und Aufteilung nach Kurs
- **Prüfungen:** Termine mit Tage-Countdown
- **Stundenplan:** Wochenansicht Mo–Sa mit Markierung der aktuellen Uhrzeit
- **Kurse:** mit eigenen Farben
- Hell- und Dunkelmodus, Export und Import als JSON
- Optional: Synchronisierung zwischen Geräten über Microsoft 365 (OneDrive)

## Starten

`index.html` im Browser öffnen. Beim ersten Start werden Beispieldaten angezeigt, die du löschen oder ersetzen kannst.

Ohne weitere Einrichtung werden alle Daten nur im `localStorage` deines Browsers gespeichert.

## Synchronisierung über Microsoft 365 (optional)

Mit einer kleinen Einrichtung durch die IT melden sich alle mit ihrem Firmenkonto an. Die Daten jeder Person liegen dann in **ihrem eigenen OneDrive** (Datei `Apps/Studienplaner/studienplaner.json`) und sind auf allen Geräten gleich. Es werden keine Daten an Dritte gesendet: Der Browser spricht direkt mit Microsoft 365.

Änderungen werden automatisch hochgeladen. Andere Geräte holen sie beim Öffnen der Seite, beim Zurückkehren zum Tab und alle 30 Sekunden.

### Einrichtung durch die IT

1. Im [Microsoft Entra Admin Center](https://entra.microsoft.com) unter **Identität → Anwendungen → App-Registrierungen** auf **Neue Registrierung** klicken.
   - Name: z. B. `Studienplaner`
   - Unterstützte Kontotypen: **Nur Konten in diesem Organisationsverzeichnis**
   - Umleitungs-URI: Plattform **Single-Page-Anwendung (SPA)**, Adresse der gehosteten Seite, z. B. `https://planer.firma.de/`
2. Unter **Authentifizierung** weitere Umleitungs-URIs ergänzen, falls nötig, z. B. `http://localhost:8080/` für die lokale Version.
3. Unter **API-Berechtigungen**: **Microsoft Graph → Delegierte Berechtigungen → `Files.ReadWrite`** hinzufügen. Falls Benutzer in eurem Mandanten keine Zustimmung geben dürfen: **Administratorzustimmung erteilen**.
4. Auf der **Übersicht** der App die **Anwendungs-ID (Client)** und die **Verzeichnis-ID (Mandant)** kopieren und in `config.js` eintragen.

Es wird kein Client-Secret benötigt. Die beiden IDs sind nicht geheim.

### Hosting

Die Seite besteht nur aus statischen Dateien und kann überall gehostet werden, wo HTTPS verfügbar ist, z. B. auf einem internen Webserver oder mit Azure Static Web Apps. Die Adresse muss als Umleitungs-URI in der App-Registrierung eingetragen sein.

### Lokale Version mit Anmeldung

Die Microsoft-Anmeldung funktioniert nicht, wenn `index.html` per Doppelklick geöffnet wird. Starte stattdessen im Projektordner einen kleinen Webserver:

```bash
python -m http.server 8080
```

Dann `http://localhost:8080/` im Browser öffnen. Diese Adresse muss als Umleitungs-URI eingetragen sein (siehe oben).

## Dateien

- `index.html` – Aufbau der Seite
- `style.css` – Gestaltung (responsiv, hell/dunkel)
- `app.js` – Logik und lokale Datenspeicherung
- `sync.js` – Anmeldung mit Microsoft und Speicherung in OneDrive
- `config.js` – IDs der App-Registrierung (leer = nur lokal)
- `vendor/msal-browser.min.js` – Microsoft-Anmeldebibliothek (MSAL.js 4.30.0, MIT-Lizenz)
