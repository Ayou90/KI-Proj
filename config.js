// Einstellungen für die Team-Synchronisierung über GitHub.
// Die gemeinsamen Daten liegen als JSON-Datei in einem GitHub-Repository.
// Alle, die mitarbeiten, brauchen Schreibzugriff auf dieses Repository.
// githubOwner leer lassen = Daten werden nur lokal im Browser gespeichert.
window.PLANNER_CONFIG = {
  githubOwner: 'Ayou90',              // Benutzer oder Organisation, der das Repo gehört
  githubRepo: 'KI-Proj',              // Name des Repositorys
  dataBranch: 'planner-data',         // Branch für die Daten (wird automatisch angelegt)
  dataPath: 'team-daten.json',        // Dateiname der Daten
  githubApi: 'https://api.github.com', // nur bei GitHub Enterprise Server ändern
};
