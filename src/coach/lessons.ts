import type { TechniqueId } from '../engine/techniques'

export interface Lesson {
  /** Ein Satz für die Übersicht */
  summary: string
  /** Worum es geht */
  idea: string
  /** Wie man das Muster am Brett findet */
  search: string
  /** Aufgabe in der Übung */
  task: string
}

/** Lernpfad: Reihenfolge wie im Solver, vom Einfachen zum Schweren. */
export const LESSONS: Record<TechniqueId, Lesson> = {
  'hidden-single-box': {
    summary: 'Eine Ziffer hat in einem Block nur noch einen Platz.',
    idea: 'Jede Ziffer muss in jedem Block genau einmal stehen. Bleibt für eine Ziffer in einem Block nur eine einzige freie Zelle übrig, gehört sie dorthin. Versteckt heißt der Single, weil die Zelle selbst noch mehrere Ziffern zuließe.',
    search: 'Nimm dir eine Ziffer vor und verfolge ihre Zeilen und Spalten in einen Block hinein, in dem sie noch fehlt. Jede bereits gesetzte gleiche Ziffer sperrt dort eine ganze Zeile oder Spalte. Bleibt nur ein Platz frei, ist er gefunden.',
    task: 'Finde eine Ziffer, die in einem Block nur noch einen Platz hat, und trage sie ein.',
  },
  'hidden-single-line': {
    summary: 'Eine Ziffer hat in einer Zeile oder Spalte nur noch einen Platz.',
    idea: 'Dieselbe Überlegung wie im Block gilt für jede Zeile und jede Spalte: Bleibt für eine Ziffer dort nur eine freie Zelle übrig, steht sie fest.',
    search: 'Geh eine Zeile oder Spalte mit wenigen freien Zellen durch und prüfe für jede fehlende Ziffer, welche freien Zellen noch infrage kommen. Gleiche Ziffern in kreuzenden Linien oder im selben Block schließen Zellen aus.',
    task: 'Finde eine Ziffer, die in einer Zeile oder Spalte nur noch einen Platz hat, und trage sie ein.',
  },
  'naked-single': {
    summary: 'In einer Zelle ist nur noch eine einzige Ziffer möglich.',
    idea: 'Hier schaust du nicht auf eine Ziffer, sondern auf eine Zelle. Stehen in ihrer Zeile, ihrer Spalte und ihrem Block zusammen bereits acht verschiedene Ziffern, bleibt für die Zelle nur die neunte.',
    search: 'Such Zellen, um die herum schon viel gefüllt ist, und zähl die Ziffern in Zeile, Spalte und Block durch. Mit Notizen erkennst du den Nackten Single sofort: In der Zelle steht nur noch ein Kandidat.',
    task: 'Finde eine Zelle, in der nur noch eine Ziffer möglich ist, und trage sie ein.',
  },
  pointing: {
    summary: 'Eine Ziffer liegt im Block auf einer Linie und wirkt über den Block hinaus.',
    idea: 'Ist eine Ziffer in einem Block nur noch in Zellen möglich, die alle in derselben Zeile oder Spalte liegen, dann steht sie sicher in einer dieser Zellen. Im Rest dieser Zeile oder Spalte außerhalb des Blocks kann sie deshalb nicht mehr vorkommen.',
    search: 'Schau in einem Block, wo eine Ziffer noch als Kandidat steht. Liegen alle diese Kandidaten in einer Linie, folge der Linie aus dem Block hinaus und streiche die Ziffer dort.',
    task: 'Tippe alle Zellen an, in denen die Ziffer im Block noch möglich ist und die gemeinsam auf eine Linie zeigen.',
  },
  claiming: {
    summary: 'Eine Ziffer liegt in einer Zeile oder Spalte ganz in einem Block.',
    idea: 'Das ist die Umkehrung der Zeigenden Kandidaten. Ist eine Ziffer in einer Zeile oder Spalte nur noch in Zellen möglich, die alle im selben Block liegen, dann steht sie sicher dort. In den übrigen Zellen dieses Blocks kann sie gestrichen werden.',
    search: 'Schau in einer Zeile oder Spalte, wo eine Ziffer noch als Kandidat steht. Liegen alle Kandidaten im selben Block, streiche die Ziffer in den anderen Zellen des Blocks.',
    task: 'Tippe alle Zellen an, in denen die Ziffer in der Zeile oder Spalte noch möglich ist und die gemeinsam in einem Block liegen.',
  },
  'naked-pair': {
    summary: 'Zwei Zellen einer Region enthalten dieselben zwei Kandidaten.',
    idea: 'Enthalten zwei Zellen derselben Zeile, Spalte oder desselben Blocks nur dieselben zwei Kandidaten, dann verteilen sich diese beiden Ziffern auf genau diese beiden Zellen. In allen anderen Zellen der Region können sie gestrichen werden.',
    search: 'Achte auf Zellen mit genau zwei Kandidaten. Findest du in derselben Region eine zweite Zelle mit demselben Kandidatenpaar, hast du ein Nacktes Paar.',
    task: 'Tippe die zwei Zellen an, die das Nackte Paar bilden.',
  },
  'hidden-pair': {
    summary: 'Zwei Ziffern kommen in einer Region nur in denselben zwei Zellen vor.',
    idea: 'Kommen zwei Ziffern in einer Region nur noch in denselben zwei Zellen als Kandidaten vor, dann sind diese Zellen für die beiden Ziffern reserviert. Alle anderen Kandidaten in diesen zwei Zellen können gestrichen werden. Versteckt ist das Paar, weil die Zellen zunächst noch weitere Kandidaten enthalten.',
    search: 'Zähl in einer Region, in welchen Zellen jede fehlende Ziffer noch möglich ist. Zwei Ziffern mit denselben zwei Plätzen bilden das Versteckte Paar.',
    task: 'Tippe die zwei Zellen an, auf die sich die beiden Ziffern beschränken.',
  },
  'naked-triple': {
    summary: 'Drei Zellen einer Region teilen sich drei Kandidaten.',
    idea: 'Das Nackte Paar lässt sich erweitern: Enthalten drei Zellen einer Region zusammen nur drei verschiedene Kandidaten, verteilen sich diese drei Ziffern auf diese drei Zellen. Nicht jede Zelle muss alle drei Kandidaten enthalten. Im Rest der Region können die drei Ziffern gestrichen werden.',
    search: 'Such in einer Region Zellen mit zwei oder drei Kandidaten und prüfe, ob drei davon zusammen mit nur drei Ziffern auskommen.',
    task: 'Tippe die drei Zellen an, die den Nackten Drilling bilden.',
  },
  'hidden-triple': {
    summary: 'Drei Ziffern kommen in einer Region nur in denselben drei Zellen vor.',
    idea: 'Kommen drei Ziffern in einer Region nur noch in denselben drei Zellen vor, sind diese Zellen für sie reserviert. Alle anderen Kandidaten in den drei Zellen können gestrichen werden. Nicht jede der drei Ziffern muss in jeder der drei Zellen stehen.',
    search: 'Such in einer Region Ziffern, die nur noch zwei oder drei Plätze haben, und prüfe, ob drei davon zusammen mit nur drei Zellen auskommen.',
    task: 'Tippe die drei Zellen an, auf die sich die drei Ziffern beschränken.',
  },
  'naked-quad': {
    summary: 'Vier Zellen einer Region teilen sich vier Kandidaten.',
    idea: 'Dasselbe Prinzip mit vier Zellen: Enthalten vier Zellen einer Region zusammen nur vier verschiedene Kandidaten, können diese vier Ziffern im Rest der Region gestrichen werden.',
    search: 'Vierlinge findest du am ehesten in Regionen mit vielen freien Zellen. Such vier Zellen mit je zwei bis vier Kandidaten, die zusammen nur vier Ziffern enthalten.',
    task: 'Tippe die vier Zellen an, die den Nackten Vierling bilden.',
  },
}

export const LEVEL_TITLES = ['', 'Einstieg', 'Grundlagen', 'Kandidaten zwischen Block und Linie', 'Paare, Drillinge, Vierlinge']
