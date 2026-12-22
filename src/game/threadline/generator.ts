import {
  areAdjacent,
  type Checkpoint,
  type Coord,
  coordKey,
  type Difficulty,
  type GameMode,
  type PuzzleLevel,
  sameCoord,
  type Wall,
  wallKey,
} from './types'

/** FNV-1a 32-bit hash for deterministic string seeds */
function hashSeed(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Fast seeded PRNG (Mulberry32) */
function createRng(seed: string): () => number {
  let a = hashSeed(seed) || 0x9e3779b9
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const DIRS: readonly Coord[] = [
  { row: -1, col: 0 },
  { row: 1, col: 0 },
  { row: 0, col: -1 },
  { row: 0, col: 1 },
]

function inBounds(r: number, c: number, rows: number, cols: number): boolean {
  return r >= 0 && r < rows && c >= 0 && c < cols
}

/**
 * Generates an organic random Hamiltonian path covering every cell in `rows x cols`
 * using the backbite Markov chain algorithm starting from a serpentine path.
 * Always succeeds in O(iterations) and creates twisty, non-repetitive puzzles.
 */
function generateHamiltonianPath(rows: number, cols: number, rng: () => number): Coord[] {
  const path: Coord[] = []
  for (let r = 0; r < rows; r++) {
    if (r % 2 === 0) {
      for (let c = 0; c < cols; c++) path.push({ row: r, col: c })
    } else {
      for (let c = cols - 1; c >= 0; c--) path.push({ row: r, col: c })
    }
  }

  const total = rows * cols
  const iterations = Math.min(6000, Math.max(350, total * 45))

  const indexAt = new Int32Array(total)
  const rebuildIndex = () => {
    for (let i = 0; i < total; i++) {
      indexAt[path[i].row * cols + path[i].col] = i
    }
  }
  rebuildIndex()

  for (let iter = 0; iter < iterations; iter++) {
    const useStart = rng() < 0.5
    const endIdx = useStart ? 0 : total - 1
    const adjIdx = useStart ? 1 : total - 2
    const endNode = path[endIdx]
    const adjNode = path[adjIdx]

    const candidates: number[] = []
    for (const d of DIRS) {
      const nr = endNode.row + d.row
      const nc = endNode.col + d.col
      if (!inBounds(nr, nc, rows, cols)) continue
      if (nr === adjNode.row && nc === adjNode.col) continue
      candidates.push(indexAt[nr * cols + nc])
    }

    if (candidates.length === 0) continue
    const chosenIdx = candidates[Math.floor(rng() * candidates.length)]

    // Reverse only the affected sub-segment
    let l = useStart ? 0 : chosenIdx + 1
    let r = useStart ? chosenIdx - 1 : total - 1
    while (l < r) {
      const tmp = path[l]
      path[l] = path[r]
      path[r] = tmp
      l++
      r--
    }
    const updateStart = useStart ? 0 : chosenIdx + 1
    const updateEnd = useStart ? chosenIdx : total
    for (let i = updateStart; i < updateEnd; i++) {
      indexAt[path[i].row * cols + path[i].col] = i
    }
  }

  // Randomly flip whole path for unbiased start/end orientation
  if (rng() < 0.5) path.reverse()
  return path
}

/** Counts turns in a path to select nice interesting checkpoint positions */
function isTurn(path: Coord[], i: number): boolean {
  if (i <= 0 || i >= path.length - 1) return false
  const dr1 = path[i].row - path[i - 1].row
  const dc1 = path[i].col - path[i - 1].col
  const dr2 = path[i + 1].row - path[i].row
  const dc2 = path[i + 1].col - path[i].col
  return dr1 !== dr2 || dc1 !== dc2
}

/**
 * Picks well-spaced checkpoints along the solution path, always placing `1` at start
 * and `K` at end, and biasing intermediate checkpoints toward corners for readability.
 */
function pickCheckpoints(path: Coord[], targetCount: number, rng: () => number): Checkpoint[] {
  const total = path.length
  const count = Math.max(2, Math.min(targetCount, total - 1))
  const indices: number[] = [0]

  const segment = (total - 1) / (count - 1)
  for (let k = 1; k < count - 1; k++) {
    const ideal = Math.round(k * segment)
    const minIdx = indices[indices.length - 1] + 2
    const maxIdx = Math.min(total - 2 - (count - 1 - k), Math.round((k + 0.45) * segment))
    const lo = Math.max(minIdx, ideal - 2)
    const hi = Math.max(lo, Math.min(maxIdx, ideal + 2))

    const window: number[] = []
    for (let idx = lo; idx <= hi; idx++) {
      if (idx > indices[indices.length - 1] && idx < total - 1) {
        window.push(idx)
      }
    }

    if (window.length === 0) {
      const fallback = Math.min(total - 2, indices[indices.length - 1] + 1)
      indices.push(fallback)
      continue
    }

    // Prefer corner/turn cells inside the window
    const turns = window.filter((idx) => isTurn(path, idx))
    const pool = turns.length > 0 && rng() < 0.78 ? turns : window
    indices.push(pool[Math.floor(rng() * pool.length)])
  }

  indices.push(total - 1)

  // Deduplicate and sort strictly ascending
  const unique = Array.from(new Set(indices)).sort((a, b) => a - b)
  return unique.map((pathIdx, i) => ({
    row: path[pathIdx].row,
    col: path[pathIdx].col,
    value: i + 1,
  }))
}

/**
 * Adds barriers between adjacent cells that are NOT consecutive in the solution path.
 * Never makes the puzzle unsolvable, while dramatically increasing strategic clarity and fun.
 */
function generateWalls(
  rows: number,
  cols: number,
  solution: Coord[],
  targetWalls: number,
  rng: () => number,
): Wall[] {
  if (targetWalls <= 0) return []

  const pathEdges = new Set<string>()
  for (let i = 0; i < solution.length - 1; i++) {
    pathEdges.add(wallKey(solution[i], solution[i + 1]))
  }

  const candidates: Wall[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (c + 1 < cols) {
        const a = { row: r, col: c }
        const b = { row: r, col: c + 1 }
        if (!pathEdges.has(wallKey(a, b))) candidates.push({ a, b })
      }
      if (r + 1 < rows) {
        const a = { row: r, col: c }
        const b = { row: r + 1, col: c }
        if (!pathEdges.has(wallKey(a, b))) candidates.push({ a, b })
      }
    }
  }

  // Fisher-Yates shuffle
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = candidates[i]
    candidates[i] = candidates[j]
    candidates[j] = tmp
  }

  return candidates.slice(0, Math.min(targetWalls, candidates.length))
}

export interface GenerateOptions {
  id: string
  index?: number
  title: string
  subtitle?: string
  rows: number
  cols: number
  difficulty: Difficulty
  checkpoints: number
  walls: number
  seed: string
  mode: GameMode
}

export function generatePuzzle(opts: GenerateOptions): PuzzleLevel {
  const rng = createRng(opts.seed)
  const solution = generateHamiltonianPath(opts.rows, opts.cols, rng)
  const checkpoints = pickCheckpoints(solution, opts.checkpoints, rng)
  const walls = generateWalls(opts.rows, opts.cols, solution, opts.walls, rng)

  return {
    id: opts.id,
    index: opts.index,
    title: opts.title,
    subtitle: opts.subtitle,
    rows: opts.rows,
    cols: opts.cols,
    difficulty: opts.difficulty,
    checkpoints,
    walls,
    solution,
    seed: opts.seed,
    mode: opts.mode,
  }
}

export const CAMPAIGN_LEVELS: PuzzleLevel[] = [
  generatePuzzle({
    id: 'camp-1',
    index: 1,
    title: 'Primer trazo',
    subtitle: 'Conecta del 1 al 4 cubriendo todo el lienzo',
    rows: 4,
    cols: 4,
    difficulty: 'facil',
    checkpoints: 4,
    walls: 0,
    seed: 'threadline-camp-01-v1',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-2',
    index: 2,
    title: 'Puntada limpia',
    subtitle: 'Sin cruces ni casillas libres',
    rows: 4,
    cols: 4,
    difficulty: 'facil',
    checkpoints: 5,
    walls: 2,
    seed: 'threadline-camp-02-v2',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-3',
    index: 3,
    title: 'Esquina de seda',
    subtitle: 'Los muros te ayudan a leer la ruta',
    rows: 5,
    cols: 5,
    difficulty: 'facil',
    checkpoints: 5,
    walls: 0,
    seed: 'threadline-camp-03-v1',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-4',
    index: 4,
    title: 'Tejido suave',
    subtitle: 'Rodea las barreras oscuras',
    rows: 5,
    cols: 5,
    difficulty: 'medio',
    checkpoints: 6,
    walls: 4,
    seed: 'threadline-camp-04-v3',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-5',
    index: 5,
    title: 'Hilván doble',
    subtitle: 'Cada giro cuenta',
    rows: 5,
    cols: 5,
    difficulty: 'medio',
    checkpoints: 7,
    walls: 6,
    seed: 'threadline-camp-05-v2',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-6',
    index: 6,
    title: 'Telar abierto',
    subtitle: 'Un tablero más amplio',
    rows: 6,
    cols: 6,
    difficulty: 'medio',
    checkpoints: 7,
    walls: 4,
    seed: 'threadline-camp-06-v1',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-7',
    index: 7,
    title: 'Cruce sereno',
    subtitle: 'Planifica antes de girar',
    rows: 6,
    cols: 6,
    difficulty: 'medio',
    checkpoints: 8,
    walls: 7,
    seed: 'threadline-camp-07-v2',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-8',
    index: 8,
    title: 'Costura fina',
    subtitle: 'Pocas pistas, mucha lógica',
    rows: 6,
    cols: 6,
    difficulty: 'dificil',
    checkpoints: 7,
    walls: 10,
    seed: 'threadline-camp-08-v4',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-9',
    index: 9,
    title: 'Nudo ciego',
    subtitle: 'Respira y traza desde las esquinas',
    rows: 7,
    cols: 7,
    difficulty: 'dificil',
    checkpoints: 9,
    walls: 9,
    seed: 'threadline-camp-09-v1',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-10',
    index: 10,
    title: 'Trama imperial',
    subtitle: 'Cuadrícula 7×7 con laberinto de barreras',
    rows: 7,
    cols: 7,
    difficulty: 'dificil',
    checkpoints: 10,
    walls: 13,
    seed: 'threadline-camp-10-v2',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-11',
    index: 11,
    title: 'Seda nocturna',
    subtitle: 'Precisión en gran formato',
    rows: 8,
    cols: 8,
    difficulty: 'maestro',
    checkpoints: 11,
    walls: 12,
    seed: 'threadline-camp-11-v1',
    mode: 'campaign',
  }),
  generatePuzzle({
    id: 'camp-12',
    index: 12,
    title: 'Obra maestra',
    subtitle: 'El desafío final de Threadline',
    rows: 8,
    cols: 8,
    difficulty: 'maestro',
    checkpoints: 12,
    walls: 18,
    seed: 'threadline-camp-12-v3',
    mode: 'campaign',
  }),
]

export function generateDailyPuzzle(dateKey: string): PuzzleLevel {
  const rng = createRng(`daily-meta-${dateKey}`)
  const isHard = rng() > 0.55
  const size = isHard ? 7 : 6
  const checkpoints = isHard ? 9 + Math.floor(rng() * 3) : 7 + Math.floor(rng() * 3)
  const walls = isHard ? 10 + Math.floor(rng() * 5) : 6 + Math.floor(rng() * 5)

  return generatePuzzle({
    id: `daily-${dateKey}`,
    title: `Puzle del Día`,
    subtitle: formatSpanishDate(dateKey),
    rows: size,
    cols: size,
    difficulty: isHard ? 'dificil' : 'medio',
    checkpoints,
    walls,
    seed: `threadline-daily-${dateKey}-v1`,
    mode: 'daily',
  })
}

export function generateCustomPuzzle(
  size: number,
  withWalls: boolean,
  nonce: string,
): PuzzleLevel {
  const clamped = Math.max(4, Math.min(8, size))
  const difficulty: Difficulty =
    clamped <= 4 ? 'facil' : clamped <= 5 ? 'medio' : clamped <= 7 ? 'dificil' : 'maestro'
  const checkpointMap: Record<number, number> = { 4: 4, 5: 6, 6: 8, 7: 10, 8: 12 }
  const wallMap: Record<number, number> = { 4: 2, 5: 5, 6: 8, 7: 12, 8: 16 }

  return generatePuzzle({
    id: `free-${clamped}-${withWalls ? 'w' : 'n'}-${nonce}`,
    title: `Modo libre ${clamped}×${clamped}`,
    subtitle: withWalls ? 'Con barreras' : 'Sin barreras',
    rows: clamped,
    cols: clamped,
    difficulty,
    checkpoints: checkpointMap[clamped] ?? 7,
    walls: withWalls ? wallMap[clamped] ?? 6 : 0,
    seed: `threadline-free-${clamped}-${withWalls ? 'w' : 'n'}-${nonce}`,
    mode: 'endless',
  })
}

export function formatSpanishDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

/**
 * Computes whether a player path completely solves the puzzle.
 * Accepts ANY valid Hamiltonian path respecting walls and ascending checkpoint order!
 */
export function isPuzzleSolved(level: PuzzleLevel, path: Coord[]): boolean {
  const total = level.rows * level.cols
  if (path.length !== total) return false

  const wallSet = new Set(level.walls.map((w) => wallKey(w.a, w.b)))
  const checkpointMap = new Map<string, number>()
  for (const cp of level.checkpoints) {
    checkpointMap.set(coordKey(cp), cp.value)
  }

  const visited = new Set<string>()
  let expectedNext = 1

  for (let i = 0; i < path.length; i++) {
    const cur = path[i]
    const k = coordKey(cur)
    if (visited.has(k)) return false
    visited.add(k)

    if (i > 0) {
      const prev = path[i - 1]
      if (!areAdjacent(prev, cur)) return false
      if (wallSet.has(wallKey(prev, cur))) return false
    }

    const cpVal = checkpointMap.get(k)
    if (cpVal !== undefined) {
      if (cpVal !== expectedNext) return false
      expectedNext++
    }
  }

  return expectedNext === level.checkpoints.length + 1
}

/**
 * Computes the best hint segment from the player's current path.
 * - If the current path matches the prefix of `level.solution`, returns the next 3 steps.
 * - Otherwise, returns the longest valid prefix length on `level.solution` so the UI
 *   can politely guide the player back on track before showing the next step.
 */
export function getHintInfo(
  level: PuzzleLevel,
  path: Coord[],
): { validPrefixLength: number; nextCells: Coord[]; diverged: boolean } {
  const sol = level.solution
  let matchLen = 0
  while (matchLen < path.length && matchLen < sol.length && sameCoord(path[matchLen], sol[matchLen])) {
    matchLen++
  }

  const diverged = path.length > matchLen
  const nextCells = sol.slice(matchLen, Math.min(sol.length, matchLen + 3))

  return {
    validPrefixLength: matchLen,
    nextCells,
    diverged,
  }
}

export const DIFFICULTY_META: Record<
  Difficulty,
  { label: string; badgeLight: string; badgeDark: string }
> = {
  facil: {
    label: 'Fácil',
    badgeLight: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    badgeDark: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  medio: {
    label: 'Medio',
    badgeLight: 'bg-sky-50 text-sky-700 border-sky-200',
    badgeDark: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  dificil: {
    label: 'Difícil',
    badgeLight: 'bg-amber-50 text-amber-800 border-amber-200',
    badgeDark: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  maestro: {
    label: 'Maestro',
    badgeLight: 'bg-rose-50 text-rose-700 border-rose-200',
    badgeDark: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
}
