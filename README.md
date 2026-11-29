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
- Team-Modus: mehrere Personen arbeiten gleichzeitig mit denselben Daten (über GitHub)

## Starten

`index.html` im Browser öffnen. Beim ersten Start werden Beispieldaten angezeigt, die du löschen oder ersetzen kannst.

Ohne weitere Einrichtung werden alle Daten nur im `localStorage` deines Browsers gespeichert.

## Team-Modus: gemeinsame Daten über GitHub

Mehrere Kolleg:innen können gleichzeitig mit denselben Daten arbeiten. Die Daten liegen als Datei `team-daten.json` auf dem Branch `planner-data` in diesem Repository. Es wird kein zusätzlicher Server und kein weiterer Dienst gebraucht.

- Änderungen werden automatisch gespeichert und erscheinen bei den anderen spätestens nach 20 Sekunden.
- Ändern zwei Personen gleichzeitig etwas, werden die Änderungen **zusammengeführt**: Pro Eintrag gewinnt die neueste Änderung, nichts wird überschrieben.
- Jede Änderung ist ein Commit auf dem Branch `planner-data`, also nachvollziehbar und wiederherstellbar.
- Das Design (hell/dunkel) bleibt pro Gerät.

> **Wichtig:** Wer das Repository lesen kann, kann auch die Team-Daten lesen. Für Firmendaten muss das Repository **privat oder intern** sein (z. B. in der Organisation eures Unternehmens), nicht öffentlich.

### Einrichtung (einmalig)

1. Das Repository in die GitHub-Organisation des Unternehmens verschieben (**Settings → General → Danger Zone → Transfer**) und auf **Internal** oder **Private** stellen.
2. In `config.js` `githubOwner` und `githubRepo` auf die neue Adresse anpassen.
3. Allen Kolleg:innen **Schreibrechte** auf das Repository geben (**Settings → Collaborators and teams**).
4. Für die Seite **GitHub Pages** aktivieren (**Settings → Pages**). Bei Repositories in einer Organisation mit GitHub Enterprise kann die Sichtbarkeit der Seite auf Mitglieder der Organisation beschränkt werden.

### Für jede Person: Token erstellen und verbinden

1. Auf GitHub: **Profilbild → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token** ([direkter Link](https://github.com/settings/personal-access-tokens/new)).
   - **Resource owner:** die Organisation bzw. der Besitzer des Repositorys
   - **Repository access:** *Only select repositories* → dieses Repository
   - **Permissions → Repository permissions → Contents:** *Read and write*
   - Ablaufdatum nach Wunsch
2. Token kopieren, im Dashboard auf **☁ Team verbinden** klicken, einfügen und auf **Verbinden** klicken.

Der Token wird nur im eigenen Browser gespeichert. Auf gemeinsam genutzten Rechnern nach der Arbeit auf **Trennen** klicken.

Falls die Organisation Fine-grained Tokens erst freigeben muss, erscheint der Token als „pending“ und muss von einem Owner der Organisation genehmigt werden. Alternativ geht ein klassischer Token mit dem Scope `repo` (bei SSO zusätzlich **Configure SSO → Authorize**).

Der Team-Modus funktioniert sowohl in der gehosteten Version als auch mit einer lokalen Kopie (`index.html` per Doppelklick öffnen).

## Dateien

- `index.html` – Aufbau der Seite
- `style.css` – Gestaltung (responsiv, hell/dunkel)
- `app.js` – Logik und lokale Datenspeicherung
- `sync.js` – Team-Synchronisierung über die GitHub-API
- `config.js` – welches Repository die Team-Daten speichert (`githubOwner` leer = nur lokal)
