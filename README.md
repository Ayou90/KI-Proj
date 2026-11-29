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

## Starten

`index.html` im Browser öffnen. Beim ersten Start werden Beispieldaten angezeigt, die du löschen oder ersetzen kannst.

Alle Daten werden im `localStorage` deines Browsers gespeichert. Sichere sie regelmäßig mit **Export**.

## Dateien

- `index.html` – Aufbau der Seite
- `style.css` – Gestaltung (responsiv, hell/dunkel)
- `app.js` – Logik und Datenspeicherung
