import { useEffect, useRef } from 'react'

/** Dauer des Feuerwerks in Millisekunden */
export const FIREWORKS_MS = 3000

const COLORS = ['#ff3b6b', '#ffb400', '#2fbf71', '#2d7ff9', '#b04cff', '#ff7a1a', '#00b8c4']
/** Startzeiten der Raketen (ms). Jede steigt kurz auf, zerplatzt und verglüht noch vor dem Ende. */
const LAUNCHES = [0, 120, 380, 620, 880, 1100, 1320, 1500]
const RISE = 400
const SPARK_LIFE = 1100

interface Rocket {
  x: number
  y: number
  start: number
  color: string
  burst: boolean
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  born: number
  color: string
  size: number
}

/**
 * Feuerwerk über der ganzen Seite, wenn ein Rätsel gelöst ist. Es fängt keine Eingaben ab
 * und räumt sich nach drei Sekunden selbst weg.
 */
export function Fireworks({ onDone }: { onDone(): void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return done.current()
    const scale = Math.min(window.devicePixelRatio || 1, 2)
    const width = window.innerWidth
    const height = window.innerHeight
    canvas.width = width * scale
    canvas.height = height * scale
    context.scale(scale, scale)

    const pick = () => COLORS[Math.floor(Math.random() * COLORS.length)]
    // Die Raketen verteilen sich über die Breite, damit nicht alle an derselben Stelle zerplatzen.
    const rockets: Rocket[] = LAUNCHES.map((start, i) => ({
      x: width * (0.14 + 0.72 * (((i * 5) % LAUNCHES.length) + Math.random() * 0.8) / LAUNCHES.length),
      y: height * (0.14 + Math.random() * 0.36),
      start,
      color: pick(),
      burst: false,
    }))
    const sparks: Spark[] = []
    const burst = ({ x, y, color }: Rocket, now: number) => {
      const second = pick()
      const power = Math.min(width, height) * (0.6 + Math.random() * 0.3)
      const count = 72
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.12
        // Zwei Ringe: ein äußerer und ein langsamerer innerer in zweiter Farbe.
        const speed = power * (i % 3 === 0 ? 0.55 : 1) * (0.85 + Math.random() * 0.3)
        sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, born: now, color: i % 3 === 0 ? second : color, size: 2.6 + Math.random() * 2 })
      }
    }

    let frame = 0
    let last = 0
    const start = performance.now()
    const draw = (time: number) => {
      const now = time - start
      if (now >= FIREWORKS_MS) return done.current()
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now

      // Die Spur verblasst, statt dass das Bild gelöscht wird: so ziehen die Funken einen Schweif.
      context.globalCompositeOperation = 'destination-out'
      context.fillStyle = 'rgb(0 0 0 / 0.22)'
      context.fillRect(0, 0, width, height)
      context.globalCompositeOperation = 'source-over'
      for (const rocket of rockets) {
        const rise = (now - rocket.start) / RISE
        if (rise < 0 || rocket.burst) continue
        if (rise >= 1) {
          rocket.burst = true
          burst(rocket, now)
          continue
        }
        // Die Rakete steigt vom unteren Rand auf und wird dabei langsamer.
        const eased = 1 - (1 - rise) ** 2
        context.globalAlpha = 0.9
        context.fillStyle = rocket.color
        context.beginPath()
        context.arc(rocket.x, height - (height - rocket.y) * eased, 3, 0, Math.PI * 2)
        context.fill()
      }
      for (const spark of sparks) {
        const age = (now - spark.born) / SPARK_LIFE
        if (age >= 1) continue
        // Luftwiderstand bremst, die Schwerkraft zieht nach unten.
        spark.vx *= 1 - 2.4 * dt
        spark.vy = spark.vy * (1 - 2.4 * dt) + height * 0.35 * dt
        spark.x += spark.vx * dt
        spark.y += spark.vy * dt
        // Gegen Ende flackern die Funken, bevor sie erlöschen.
        const flicker = age > 0.6 ? 0.55 + 0.45 * Math.sin(now / 28 + spark.size * 40) : 1
        context.globalAlpha = Math.min(1, (1 - age) * 1.8) * flicker
        context.fillStyle = spark.color
        context.beginPath()
        context.arc(spark.x, spark.y, spark.size * (1 - age * 0.5), 0, Math.PI * 2)
        context.fill()
      }
      context.globalAlpha = 1
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    // Läuft die Seite im Hintergrund, kommen keine Bilder; das Ende kommt trotzdem.
    const timeout = setTimeout(() => done.current(), FIREWORKS_MS + 200)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timeout)
    }
  }, [])

  return <canvas ref={ref} className="fireworks" aria-hidden="true" />
}
