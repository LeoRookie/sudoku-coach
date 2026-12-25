import type { Difficulty, Puzzle } from '../engine/generator'
import GeneratorWorker from './generator.worker?worker&inline'

/** Erzeugt ein Rätsel im Hintergrund, damit die Oberfläche währenddessen nicht einfriert. */
export function createPuzzle(difficulty: Difficulty): Promise<Puzzle> {
  return new Promise((resolve, reject) => {
    const worker = new GeneratorWorker()
    worker.onmessage = (event: MessageEvent<Puzzle>) => {
      worker.terminate()
      resolve(event.data)
    }
    worker.onerror = (event) => {
      worker.terminate()
      reject(new Error(event.message))
    }
    worker.postMessage(difficulty)
  })
}
