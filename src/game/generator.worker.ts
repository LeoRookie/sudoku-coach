import { generatePuzzle, type Difficulty } from '../engine/generator'

self.onmessage = (event: MessageEvent<Difficulty>) => self.postMessage(generatePuzzle(event.data))
