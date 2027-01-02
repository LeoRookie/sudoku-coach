# Sudoku-Coach

Eine Sudoku-Webapp für klassisches 9x9. Sie läuft komplett im Browser, ohne Server.

## Funktionen

- Spielbrett mit Notizen, Rückgängig/Wiederholen, Pause und Spielzeit
- Fehlerprüfung sofort oder auf Knopfdruck
- Einstellungen: Markierungen (Fehler, doppelte und gleiche Ziffern, Zeile/Spalte/Block) und Hilfen einzeln schaltbar
- Kindermodus (je Profil, Umschalter „Kinder“ unter dem Titel): Bretter 4x4 und 6x6 in drei Stufen, große Felder, Hilfe in einfachen Worten, ohne Uhr und Fehlerzähler; richtige Zahlen leuchten grün auf, ein gelöstes Rätsel wird mit einem Feuerwerk gefeiert und bringt je nach Stufe 1 bis 3 Sterne; der Ziffernblock am Feld gilt auch hier
- Farbschema wählbar: Hell, Beige (augenfreundlich), Dunkel und Apricot; ohne Wahl richtet sich die App nach dem Gerät
- Optionaler Ziffernblock direkt am Feld für Ziffern und Notizen
- Drucken: Knopf neben „Spielen/Lernen“ und im Kindermodus neben den Stufen; ein A4-Blatt mit zwei 9x9, drei 6x6 oder vier 4x4 in der eingestellten Schwierigkeit
- Gestufte Hinweise: erst die Technik, dann die Region, dann die Lösung mit Begründung und farbiger Darstellung
- Lernbereich: je Technik eine Lektion mit Beispiel und Übungsrätseln, Fortschritt je Technik
- Neue Rätsel entstehen auf dem Gerät und haben immer genau eine Lösung
- Vier Schwierigkeitsgrade nach den benötigten Lösungstechniken
- Der Spielstand bleibt im Browser gespeichert

Tastatur: Pfeiltasten, 1-9, Entf/Rücktaste, N für Notizen, Strg+Z und Strg+Y.

## Schwierigkeitsgrade

| Stufe | Schwerste benötigte Technik |
|---|---|
| Leicht | Versteckter Single im Block |
| Mittel | Versteckter Single in Zeile oder Spalte, Nackter Single |
| Schwer | Zeigende Kandidaten, Block-Linien-Kandidaten |
| Experte | Paare, Drillinge, Nackter Vierling |

## Profile

Beim ersten Start legt man ein Profil mit eindeutigem Namen an; die App vergibt dazu eine ID (z. B. `P-7K3F`).
Spielstand, Spielzeit, Einstellungen und Lernfortschritt gehören zum Profil. Über das runde Kürzel oben rechts
lässt sich das Profil wechseln oder ein weiteres anlegen. Eine Suchleiste filtert die Liste bei jeder Tasteneingabe
nach Name oder ID.

Die Seite „Profilverwaltung“ (Link in der untersten Zeile der Einstellungen, Adresse `#verwaltung`) zeigt alle Profile
in einer Tabelle mit ihren Ständen und Einstellungen. Dort lassen sich Profile nach einer Rückfrage endgültig löschen.

Die Profile liegen in einer zentralen Tabelle `profiles` in einem Supabase-Projekt (Erprobung, ohne Zugangskontrolle:
jeder Nutzer der App sieht alle Profile, kann jedes auswählen und jedes löschen). Einrichtung:

1. In Supabase ein Projekt anlegen und `server/profiles.sql` im SQL Editor ausführen.
   Eine Tabelle aus der Zeit vor der Profilverwaltung bekommt das Löschrecht mit `server/profiles-loeschen.sql`;
   ohne diesen Nachtrag meldet die App beim Löschen, dass es noch nicht freigeschaltet ist.
2. Adresse und öffentlichen Schlüssel (publishable key) in `.env.production` eintragen:
   `VITE_SUPABASE_URL=https://xxxx.supabase.co` und `VITE_SUPABASE_KEY=sb_publishable_...`.
   Der geheime Schlüssel (secret key) gehört nicht ins Repository.

Fehlen die Werte, liegen die Profile ersatzweise in einer Tabelle im Browser (`localStorage`).
Die App hält außerdem eine Kopie des aktiven Profils auf dem Gerät: Ohne Verbindung wird damit weitergespielt,
Änderungen werden nachgereicht (roter Punkt am Kürzel). Öffnen zwei Geräte dasselbe Profil gleichzeitig,
gilt der zuletzt gespeicherte Stand.

## Veröffentlichung

Jede Änderung auf `main` wird automatisch gebaut und unter https://leorookie.github.io/sudoku-coach/ bereitgestellt
(Workflow `.github/workflows/deploy.yml`, GitHub Pages mit Quelle „GitHub Actions“).

## Entwicklung

```sh
npm install
npm run dev     # lokal starten
npm test        # Tests
npm run build   # Typprüfung und fertige App in dist/
```

| Ordner | Inhalt |
|---|---|
| `src/engine` | Brett, Suche, Techniken, Solver, Generator (ohne Oberfläche nutzbar) |
| `src/coach` | Hinweise, Begründungen, Lektionen, Übungsstellungen |
| `src/game` | Spielregeln, Spielstand, Speicherung |
| `src/kids` | Kindermodus: eigene kleine Engine für 4x4 und 6x6 samt Oberfläche |
| `src/profiles` | Profilablage (Server oder Browser), aktives Profil, Abgleich |
| `server` | SQL für die Profiltabelle |
| `src/ui` | Oberfläche (React) |

Neue Techniken werden in `src/engine/techniques.ts` ergänzt, dazu eine Lektion in `src/coach/lessons.ts`,
Texte in `src/coach/hints.ts` und Übungsstellungen in `src/coach/positions.ts`.
