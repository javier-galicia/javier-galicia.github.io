export interface Coord {
  row: number
  col: number
}

/**
 * A wall placed between two orthogonally adjacent cells `a` and `b`.
 */
export interface Wall {
  a: Coord
  b: Coord
}

export interface Checkpoint extends Coord {
  value: number
}

export type Difficulty = 'facil' | 'medio' | 'dificil' | 'maestro'

export type GameMode = 'campaign' | 'daily' | 'endless'

export type ThreadPaletteId = 'seda' | 'oceano' | 'bosque' | 'ambar'

export interface ThreadPalette {
  id: ThreadPaletteId
  label: string
  start: string
  mid: string
  end: string
  accent: string
  glow: string
  swatch: string
}

export const THREAD_PALETTES: Record<ThreadPaletteId, ThreadPalette> = {
  seda: {
    id: 'seda',
    label: 'Seda Coral',
    start: '#FF6B4A',
    mid: '#E8436A',
    end: '#635BFF',
    accent: '#E8436A',
    glow: 'rgba(232, 67, 106, 0.36)',
    swatch: 'linear-gradient(135deg, #FF6B4A, #E8436A, #635BFF)',
  },
  oceano: {
    id: 'oceano',
    label: 'Zafiro',
    start: '#06B6D4',
    mid: '#2563EB',
    end: '#7C3AED',
    accent: '#2563EB',
    glow: 'rgba(37, 99, 235, 0.36)',
    swatch: 'linear-gradient(135deg, #06B6D4, #2563EB, #7C3AED)',
  },
  bosque: {
    id: 'bosque',
    label: 'Esmeralda',
    start: '#10B981',
    mid: '#0D9488',
    end: '#0284C7',
    accent: '#0D9488',
    glow: 'rgba(13, 148, 136, 0.36)',
    swatch: 'linear-gradient(135deg, #10B981, #0D9488, #0284C7)',
  },
  ambar: {
    id: 'ambar',
    label: 'Ámbar',
    start: '#F59E0B',
    mid: '#EA580C',
    end: '#BE123C',
    accent: '#EA580C',
    glow: 'rgba(234, 88, 12, 0.36)',
    swatch: 'linear-gradient(135deg, #F59E0B, #EA580C, #BE123C)',
  },
}

export interface PuzzleLevel {
  id: string
  index?: number
  title: string
  subtitle?: string
  rows: number
  cols: number
  difficulty: Difficulty
  checkpoints: Checkpoint[]
  walls: Wall[]
  /** One guaranteed valid Hamiltonian solution covering all cells in checkpoint order. */
  solution: Coord[]
  seed: string
  mode: GameMode
}

export interface LevelCompletionRecord {
  levelId: string
  bestMs: number
  perfect: boolean
  completedAt: string
}

export interface PlayerProgress {
  completed: Record<string, LevelCompletionRecord>
  dailyCompletedDates: string[]
  streak: number
  lastDailyDate: string | null
  totalSolved: number
  theme: 'light' | 'dark'
  palette: ThreadPaletteId
  soundEnabled: boolean
}

export interface LevelCompletePayload {
  elapsedMs: number
  moves: number
  hintsUsed: number
  undos: number
  errors: number
  perfect: boolean
}

export function coordKey(c: Coord): string {
  return `${c.row},${c.col}`
}

export function wallKey(a: Coord, b: Coord): string {
  const k1 = coordKey(a)
  const k2 = coordKey(b)
  return k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`
}

export function areAdjacent(a: Coord, b: Coord): boolean {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1
}

export function sameCoord(a: Coord, b: Coord): boolean {
  return a.row === b.row && a.col === b.col
}
