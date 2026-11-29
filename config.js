// Zugangsdaten für die Cloud-Synchronisierung (Supabase).
// Leer lassen = Daten werden nur lokal im Browser gespeichert.
//
// Beides findest du in Supabase unter: Project Settings → API Keys / Data API.
// Der "anon"/"publishable" Key ist öffentlich gedacht und darf im Code stehen –
// geschützt werden die Daten durch die Regeln in supabase-setup.sql.
window.PLANNER_CONFIG = {
  supabaseUrl: '',      // z. B. 'https://abcdefgh.supabase.co'
  supabaseAnonKey: '',  // z. B. 'sb_publishable_...' oder 'eyJhbGciOi...'
};
