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
- Optional: automatische Synchronisierung zwischen Geräten

## Starten

`index.html` im Browser öffnen. Beim ersten Start werden Beispieldaten angezeigt, die du löschen oder ersetzen kannst.

Ohne weitere Einrichtung werden alle Daten im `localStorage` deines Browsers gespeichert.

## Synchronisierung zwischen Geräten (optional)

Mit einem kostenlosen [Supabase](https://supabase.com)-Projekt sind die Daten auf allen Geräten gleich (Online-Version, lokale Kopie, Handy):

1. Auf supabase.com ein neues Projekt anlegen.
2. Im **SQL Editor** den Inhalt von `supabase-setup.sql` ausführen.
3. Unter **Project Settings → API Keys** die Projekt-URL und den `anon`/`publishable` Key in `config.js` eintragen.
4. Im Dashboard oben auf **☁ Anmelden** klicken, registrieren und anmelden – auf jedem Gerät mit demselben Konto.

Änderungen werden automatisch hochgeladen. Andere Geräte holen sie beim Öffnen der Seite, beim Zurückkehren zum Tab und alle 30 Sekunden.

## Dateien

- `index.html` – Aufbau der Seite
- `style.css` – Gestaltung (responsiv, hell/dunkel)
- `app.js` – Logik und lokale Datenspeicherung
- `sync.js` – Cloud-Synchronisierung über Supabase
- `config.js` – Supabase-Zugangsdaten (leer = nur lokal)
- `supabase-setup.sql` – Tabelle und Zugriffsregeln für Supabase
- `vendor/supabase.js` – Supabase-Bibliothek (supabase-js 2.99.3, MIT-Lizenz)
