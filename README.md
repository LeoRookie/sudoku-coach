# Sudoku-Coach

Eine Sudoku-Webapp für klassisches 9x9. Sie läuft komplett im Browser, ohne Server.

## Funktionen

- Spielbrett mit Notizen, Rückgängig/Wiederholen, Pause und Spielzeit
- Fehlerprüfung sofort oder auf Knopfdruck
- Einstellungen: Markierungen (Fehler, doppelte und gleiche Ziffern, Zeile/Spalte/Block) und Hilfen einzeln schaltbar
- Optionaler Ziffernblock direkt am Feld für Ziffern und Notizen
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
lässt sich das Profil wechseln oder ein weiteres anlegen. Die Profiltabelle liegt im Speicher des Browsers
(`localStorage`), ohne Zugangskontrolle: Jeder, der die App in diesem Browser öffnet, kann jedes Profil auswählen.
Auf anderen Geräten oder in anderen Browsern sind die Profile nicht sichtbar.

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
| `src/profiles` | Profiltabelle, aktives Profil |
| `src/ui` | Oberfläche (React) |

Neue Techniken werden in `src/engine/techniques.ts` ergänzt, dazu eine Lektion in `src/coach/lessons.ts`,
Texte in `src/coach/hints.ts` und Übungsstellungen in `src/coach/positions.ts`.
