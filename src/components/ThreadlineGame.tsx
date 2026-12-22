import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Star,
  Undo2,
} from 'lucide-react'
import { soundFx } from '../game/threadline/audio'
import { DIFFICULTY_META, getHintInfo, isPuzzleSolved } from '../game/threadline/generator'
import {
  areAdjacent,
  type Coord,
  coordKey,
  type LevelCompletePayload,
  type PuzzleLevel,
  sameCoord,
  THREAD_PALETTES,
  type ThreadPaletteId,
  wallKey,
} from '../game/threadline/types'

export interface ThreadlineGameProps {
  level: PuzzleLevel
  theme?: 'light' | 'dark'
  palette?: ThreadPaletteId
  soundEnabled?: boolean
  onComplete?: (result: LevelCompletePayload) => void
  onNextLevel?: () => void
  hasNextLevel?: boolean
  bestMs?: number
  alreadyCompleted?: boolean
}

const CELL_SIZE = 80
const BOARD_PAD = 24
const CORNER_RADIUS = 20

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function cellCenter(c: Coord): { x: number; y: number } {
  return {
    x: BOARD_PAD + c.col * CELL_SIZE + CELL_SIZE / 2,
    y: BOARD_PAD + c.row * CELL_SIZE + CELL_SIZE / 2,
  }
}

function buildSmoothPath(coords: Coord[], radius = CORNER_RADIUS): string {
  if (coords.length === 0) return ''
  const pts = coords.map(cellCenter)
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`

  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1]
    const curr = pts[i]
    const next = pts[i + 1]

    const dx1 = curr.x - prev.x
    const dy1 = curr.y - prev.y
    const dx2 = next.x - curr.x
    const dy2 = next.y - curr.y
    const len1 = Math.hypot(dx1, dy1)
    const len2 = Math.hypot(dx2, dy2)

    if (len1 === 0 || len2 === 0) continue

    const r = Math.min(radius, len1 / 2, len2 / 2)
    const startX = curr.x - (dx1 / len1) * r
    const startY = curr.y - (dy1 / len1) * r
    const endX = curr.x + (dx2 / len2) * r
    const endY = curr.y + (dy2 / len2) * r

    d += ` L ${startX.toFixed(2)} ${startY.toFixed(2)} Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${endX.toFixed(2)} ${endY.toFixed(2)}`
  }
  const last = pts[pts.length - 1]
  d += ` L ${last.x} ${last.y}`
  return d
}

interface ConfettiPiece {
  id: number
  tx: number
  ty: number
  rot: number
  color: string
  size: number
  delay: number
}

function createConfetti(colors: string[]): ConfettiPiece[] {
  const pieces: ConfettiPiece[] = []
  for (let i = 0; i < 24; i++) {
    const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.25
    const dist = 56 + Math.random() * 94
    pieces.push({
      id: i,
      tx: Math.cos(angle) * dist,
      ty: Math.sin(angle) * dist - 14,
      rot: (Math.random() - 0.5) * 480,
      color: colors[i % colors.length],
      size: 6 + Math.random() * 6,
      delay: Math.random() * 0.08,
    })
  }
  return pieces
}

export const ThreadlineGame: React.FC<ThreadlineGameProps> = ({
  level,
  theme = 'light',
  palette = 'seda',
  soundEnabled = true,
  onComplete,
  onNextLevel,
  hasNextLevel = false,
  bestMs,
}) => {
  const colors = THREAD_PALETTES[palette]
  const isDark = theme === 'dark'

  const totalCells = level.rows * level.cols
  const boardWidth = level.cols * CELL_SIZE + BOARD_PAD * 2
  const boardHeight = level.rows * CELL_SIZE + BOARD_PAD * 2

  const checkpointMap = useMemo(() => {
    const m = new Map<string, number>()
    for (const cp of level.checkpoints) {
      m.set(coordKey(cp), cp.value)
    }
    return m
  }, [level.checkpoints])

  const startCoord = useMemo<Coord>(() => {
    const first = level.checkpoints.find((c) => c.value === 1) ?? level.solution[0]
    return { row: first.row, col: first.col }
  }, [level.checkpoints, level.solution])

  const wallSet = useMemo(() => {
    return new Set(level.walls.map((w) => wallKey(w.a, w.b)))
  }, [level.walls])

  // Core game state
  const [path, setPath] = useState<Coord[]>([startCoord])
  const [isDragging, setIsDragging] = useState(false)
  const [hoverCell, setHoverCell] = useState<Coord | null>(null)
  const [solved, setSolved] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [timerRunning, setTimerRunning] = useState(false)
  const [hintsUsed, setHintsUsed] = useState(0)
  const [hintSegment, setHintSegment] = useState<Coord[] | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'warn' | 'info' } | null>(null)
  const [flashedWall, setFlashedWall] = useState<string | null>(null)
  const [flashedNode, setFlashedNode] = useState<string | null>(null)
  const [boardShake, setBoardShake] = useState(false)
  const [poppedKey, setPoppedKey] = useState<string | null>(null)
  const [confetti, setConfetti] = useState<ConfettiPiece[]>([])
  const [finalStats, setFinalStats] = useState<LevelCompletePayload | null>(null)

  const svgRef = useRef<SVGSVGElement | null>(null)
  const pathRef = useRef<Coord[]>(path)
  const solvedRef = useRef(solved)
  const timerStartRef = useRef<number | null>(null)
  const accumulatedMsRef = useRef<number>(0)
  const noticeTimerRef = useRef<number | null>(null)
  const feedbackTimerRef = useRef<number | null>(null)
  const completionFiredRef = useRef(false)
  const countersRef = useRef({ moves: 0, undos: 0, hintsUsed: 0, errors: 0 })

  pathRef.current = path
  solvedRef.current = solved

  // Reset board cleanly whenever level changes
  useEffect(() => {
    const initial = [startCoord]
    setPath(initial)
    pathRef.current = initial
    setIsDragging(false)
    setHoverCell(null)
    setSolved(false)
    solvedRef.current = false
    setElapsedMs(0)
    setTimerRunning(false)
    timerStartRef.current = null
    accumulatedMsRef.current = 0
    setHintsUsed(0)
    countersRef.current = { moves: 0, undos: 0, hintsUsed: 0, errors: 0 }
    setHintSegment(null)
    setNotice(null)
    setFlashedWall(null)
    setFlashedNode(null)
    setBoardShake(false)
    setPoppedKey(null)
    setConfetti([])
    setFinalStats(null)
    completionFiredRef.current = false
  }, [level.id, startCoord])

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current)
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current)
    }
  }, [])

  // Timer tick
  useEffect(() => {
    if (!timerRunning || solved) return
    const id = window.setInterval(() => {
      if (timerStartRef.current !== null) {
        setElapsedMs(accumulatedMsRef.current + (Date.now() - timerStartRef.current))
      }
    }, 100)
    return () => window.clearInterval(id)
  }, [timerRunning, solved])

  const startTimerIfNeeded = useCallback(() => {
    if (timerStartRef.current === null && !solvedRef.current) {
      timerStartRef.current = Date.now()
      setTimerRunning(true)
    }
  }, [])

  const showNotice = useCallback((text: string, tone: 'warn' | 'info' = 'warn', durationMs = 2400) => {
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current)
    setNotice({ text, tone })
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), durationMs)
  }, [])

  const triggerBlockedFeedback = useCallback(
    (wall?: string, nodeKey?: string, message?: string) => {
      countersRef.current.errors += 1
      if (wall) setFlashedWall(wall)
      if (nodeKey) setFlashedNode(nodeKey)
      setBoardShake(false)
      requestAnimationFrame(() => setBoardShake(true))
      if (soundEnabled) soundFx.blocked()
      if (message) showNotice(message, 'warn')

      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current)
      feedbackTimerRef.current = window.setTimeout(() => {
        setFlashedWall(null)
        setFlashedNode(null)
        setBoardShake(false)
      }, 420)
    },
    [soundEnabled, showNotice],
  )

  const highestCheckpointIn = useCallback(
    (currentPath: Coord[]) => {
      let maxVal = 0
      for (const c of currentPath) {
        const val = checkpointMap.get(coordKey(c))
        if (val !== undefined && val > maxVal) maxVal = val
      }
      return maxVal
    },
    [checkpointMap],
  )

  const commitSolved = useCallback(
    (finalPath: Coord[]) => {
      if (completionFiredRef.current) return
      completionFiredRef.current = true
      solvedRef.current = true
      setSolved(true)
      setIsDragging(false)
      setHintSegment(null)
      setNotice(null)

      const nowMs =
        timerStartRef.current !== null
          ? accumulatedMsRef.current + (Date.now() - timerStartRef.current)
          : accumulatedMsRef.current
      accumulatedMsRef.current = nowMs
      timerStartRef.current = null
      setElapsedMs(nowMs)
      setTimerRunning(false)

      const payload: LevelCompletePayload = {
        elapsedMs: Math.max(500, nowMs),
        moves: countersRef.current.moves,
        hintsUsed: countersRef.current.hintsUsed,
        undos: countersRef.current.undos,
        errors: countersRef.current.errors,
        perfect: countersRef.current.hintsUsed === 0 && countersRef.current.errors === 0,
      }
      setFinalStats(payload)
      setConfetti(createConfetti([colors.start, colors.mid, colors.end, '#FBBF24', '#34D399']))
      if (soundEnabled) soundFx.victory()

      // Keep reference to finalPath to ensure React renders completed length cleanly
      setPath(finalPath)
      onComplete?.(payload)
    },
    [colors.end, colors.mid, colors.start, onComplete, soundEnabled],
  )

  const canStepInto = useCallback(
    (currentPath: Coord[], target: Coord): { ok: true } | { ok: false; reason: 'wall' | 'checkpoint' | 'visited'; expected?: number } => {
      const tip = currentPath[currentPath.length - 1]
      if (!areAdjacent(tip, target)) return { ok: false, reason: 'visited' }

      if (wallSet.has(wallKey(tip, target))) {
        return { ok: false, reason: 'wall' }
      }

      if (currentPath.some((c) => sameCoord(c, target))) {
        return { ok: false, reason: 'visited' }
      }

      const targetCp = checkpointMap.get(coordKey(target))
      const expectedNext = highestCheckpointIn(currentPath) + 1
      if (targetCp !== undefined && targetCp !== expectedNext) {
        return { ok: false, reason: 'checkpoint', expected: expectedNext }
      }

      return { ok: true }
    },
    [checkpointMap, highestCheckpointIn, wallSet],
  )

  const attemptStep = useCallback(
    (target: Coord, silentBlocked = false): boolean => {
      if (solvedRef.current) return false
      if (target.row < 0 || target.row >= level.rows || target.col < 0 || target.col >= level.cols) {
        return false
      }

      const current = pathRef.current
      const tip = current[current.length - 1]
      if (sameCoord(tip, target)) return true

      // Backtrack 1 cell
      if (current.length >= 2 && sameCoord(current[current.length - 2], target)) {
        const next = current.slice(0, -1)
        pathRef.current = next
        setPath(next)
        setHintSegment(null)
        setNotice(null)
        if (soundEnabled) soundFx.backtrack(next.length / totalCells)
        return true
      }

      if (!areAdjacent(tip, target)) return false

      const check = canStepInto(current, target)
      if (!check.ok) {
        if (!silentBlocked) {
          if (check.reason === 'wall') {
            triggerBlockedFeedback(wallKey(tip, target), undefined, 'Hay una barrera en ese borde')
          } else if (check.reason === 'checkpoint') {
            triggerBlockedFeedback(
              undefined,
              coordKey(target),
              `Primero pasa por el nodo ${check.expected}`,
            )
          }
        }
        return false
      }

      startTimerIfNeeded()
      const next = [...current, target]
      pathRef.current = next
      setPath(next)
      setHintSegment(null)

      countersRef.current.moves += 1

      const cpVal = checkpointMap.get(coordKey(target))
      const isFinalCp = cpVal === level.checkpoints.length

      if (cpVal !== undefined) {
        setPoppedKey(coordKey(target))
        window.setTimeout(() => setPoppedKey(null), 300)
        if (soundEnabled) soundFx.checkpoint(cpVal - 1)
      } else if (soundEnabled) {
        soundFx.step(next.length / totalCells)
      }

      if (isPuzzleSolved(level, next)) {
        commitSolved(next)
      } else if (isFinalCp && next.length < totalCells) {
        const missing = totalCells - next.length
        showNotice(
          missing === 1
            ? 'Te falta 1 casilla por cubrir'
            : `Te faltan ${missing} casillas por cubrir`,
          'info',
          2800,
        )
      } else {
        setNotice(null)
      }

      return true
    },
    [
      canStepInto,
      checkpointMap,
      commitSolved,
      level,
      showNotice,
      soundEnabled,
      startTimerIfNeeded,
      totalCells,
      triggerBlockedFeedback,
    ],
  )

  /** Smoothly advances through straight or single-bend corner skips during fast dragging */
  const moveTowardCell = useCallback(
    (target: Coord, silentBlocked: boolean) => {
      const current = pathRef.current
      const tip = current[current.length - 1]
      if (sameCoord(tip, target)) return

      // Trim directly if pointer dragged onto an earlier cell while dragging fast? Only allow backtracking 1 step
      const idx = current.findIndex((c) => sameCoord(c, target))
      if (idx !== -1 && idx === current.length - 2) {
        attemptStep(target, true)
        return
      }

      const dr = target.row - tip.row
      const dc = target.col - tip.col
      const dist = Math.abs(dr) + Math.abs(dc)

      if (dist === 1) {
        attemptStep(target, silentBlocked)
        return
      }

      // Straight multi-cell swipe interpolation
      if (dr === 0 || dc === 0) {
        const stepR = Math.sign(dr)
        const stepC = Math.sign(dc)
        const steps = Math.max(Math.abs(dr), Math.abs(dc))
        for (let i = 1; i <= steps; i++) {
          const mid = { row: tip.row + stepR * i, col: tip.col + stepC * i }
          if (!attemptStep(mid, i < steps ? true : silentBlocked)) break
        }
        return
      }

      // Diagonal corner cut (1,1): auto-route if exactly one orthogonal bridge is valid
      if (Math.abs(dr) === 1 && Math.abs(dc) === 1) {
        const candA = { row: tip.row + dr, col: tip.col }
        const candB = { row: tip.row, col: tip.col + dc }
        const aOk = canStepInto(current, candA).ok
        const bOk = canStepInto(current, candB).ok
        if (aOk && !bOk) {
          if (attemptStep(candA, true)) attemptStep(target, true)
        } else if (bOk && !aOk) {
          if (attemptStep(candB, true)) attemptStep(target, true)
        }
      }
    },
    [attemptStep, canStepInto],
  )

  const getCellFromPointer = useCallback(
    (clientX: number, clientY: number): Coord | null => {
      const svg = svgRef.current
      if (!svg) return null
      const rect = svg.getBoundingClientRect()
      const svgX = ((clientX - rect.left) / rect.width) * boardWidth
      const svgY = ((clientY - rect.top) / rect.height) * boardHeight
      const col = Math.floor((svgX - BOARD_PAD) / CELL_SIZE)
      const row = Math.floor((svgY - BOARD_PAD) / CELL_SIZE)
      if (row < 0 || row >= level.rows || col < 0 || col >= level.cols) return null
      return { row, col }
    },
    [boardHeight, boardWidth, level.cols, level.rows],
  )

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (solvedRef.current) return
    const cell = getCellFromPointer(e.clientX, e.clientY)
    if (!cell) return

    e.currentTarget.setPointerCapture(e.pointerId)
    const current = pathRef.current
    const existingIdx = current.findIndex((c) => sameCoord(c, cell))

    if (existingIdx !== -1) {
      // Clicking an earlier cell along the drawn thread rewinds smoothly to it
      if (existingIdx < current.length - 1) {
        const trimmed = current.slice(0, existingIdx + 1)
        pathRef.current = trimmed
        setPath(trimmed)
        setHintSegment(null)
        setNotice(null)
        if (soundEnabled) soundFx.backtrack(trimmed.length / totalCells)
      }
      setIsDragging(true)
      return
    }

    // Clicking an adjacent cell advances one step AND begins dragging
    const tip = current[current.length - 1]
    if (areAdjacent(tip, cell)) {
      const moved = attemptStep(cell, false)
      if (moved) setIsDragging(true)
    } else {
      // Helpful gentle nudge if user clicks far away
      showNotice('Continúa el hilo desde la punta brillante', 'info', 1800)
    }
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const cell = getCellFromPointer(e.clientX, e.clientY)
    setHoverCell(cell)
    if (!isDragging || solvedRef.current || !cell) return
    moveTowardCell(cell, false)
  }

  const handlePointerUp = () => {
    setIsDragging(false)
  }

  const handleUndo = useCallback(() => {
    if (solvedRef.current) return
    const current = pathRef.current
    if (current.length <= 1) return
    const next = current.slice(0, -1)
    pathRef.current = next
    setPath(next)
    setHintSegment(null)
    setNotice(null)
    countersRef.current.undos += 1
    if (soundEnabled) soundFx.backtrack(next.length / totalCells)
  }, [soundEnabled, totalCells])

  const handleReset = useCallback(() => {
    const initial = [startCoord]
    pathRef.current = initial
    setPath(initial)
    setSolved(false)
    solvedRef.current = false
    completionFiredRef.current = false
    setIsDragging(false)
    setHintSegment(null)
    setNotice(null)
    setConfetti([])
    setFinalStats(null)
    setElapsedMs(0)
    accumulatedMsRef.current = 0
    timerStartRef.current = null
    setTimerRunning(false)
    countersRef.current = { moves: 0, undos: 0, hintsUsed: 0, errors: 0 }
    setHintsUsed(0)
    if (soundEnabled) soundFx.reset()
  }, [soundEnabled, startCoord])

  const handleHint = useCallback(() => {
    if (solvedRef.current) return
    startTimerIfNeeded()
    const info = getHintInfo(level, pathRef.current)
    countersRef.current.hintsUsed += 1
    setHintsUsed(countersRef.current.hintsUsed)
    if (soundEnabled) soundFx.hint()

    if (info.diverged) {
      // Gently rewind to the valid prefix and display the next guide cells
      const safePrefix = level.solution.slice(0, Math.max(1, info.validPrefixLength))
      pathRef.current = safePrefix
      setPath(safePrefix)
      setHintSegment([safePrefix[safePrefix.length - 1], ...info.nextCells])
      showNotice('Ajustamos el hilo al último punto válido y mostramos la guía', 'info', 3000)
    } else if (info.nextCells.length > 0) {
      const tip = pathRef.current[pathRef.current.length - 1]
      setHintSegment([tip, ...info.nextCells])
      showNotice('Sigue la guía punteada', 'info', 2400)
    }
  }, [level, showNotice, soundEnabled, startTimerIfNeeded])

  // Keyboard controls (Arrows / WASD, Backspace/Z, R, H, N)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return

      const key = e.key.toLowerCase()
      if (solvedRef.current) {
        if ((key === 'n' || key === 'enter') && hasNextLevel && onNextLevel) {
          e.preventDefault()
          onNextLevel()
        }
        return
      }

      const tip = pathRef.current[pathRef.current.length - 1]
      let target: Coord | null = null
      if (key === 'arrowup' || key === 'w') target = { row: tip.row - 1, col: tip.col }
      else if (key === 'arrowdown' || key === 's') target = { row: tip.row + 1, col: tip.col }
      else if (key === 'arrowleft' || key === 'a') target = { row: tip.row, col: tip.col - 1 }
      else if (key === 'arrowright' || key === 'd') target = { row: tip.row, col: tip.col + 1 }

      if (target) {
        e.preventDefault()
        attemptStep(target, false)
        return
      }

      if (key === 'backspace' || key === 'z') {
        e.preventDefault()
        handleUndo()
      } else if (key === 'r') {
        e.preventDefault()
        handleReset()
      } else if (key === 'h') {
        e.preventDefault()
        handleHint()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [attemptStep, handleHint, handleReset, handleUndo, hasNextLevel, onNextLevel])

  // Derived visual data
  const visitedSet = useMemo(() => new Set(path.map(coordKey)), [path])
  const currentTip = path[path.length - 1]
  const highestVisitedCp = useMemo(() => highestCheckpointIn(path), [highestCheckpointIn, path])
  const nextRequiredCp = Math.min(highestVisitedCp + 1, level.checkpoints.length)
  const coveragePct = Math.round((path.length / totalCells) * 100)

  const smoothThreadD = useMemo(() => buildSmoothPath(path, CORNER_RADIUS), [path])
  const smoothHintD = useMemo(
    () => (hintSegment && hintSegment.length >= 2 ? buildSmoothPath(hintSegment, 16) : ''),
    [hintSegment],
  )

  const gradId = `threadline-grad-${level.id}-${palette}`
  const glowFilterId = `threadline-glow-${level.id}`
  const diffMeta = DIFFICULTY_META[level.difficulty]

  const finalTipCenter = cellCenter(currentTip)

  return (
    <div className="flex w-full max-w-[580px] flex-col items-center gap-3.5 select-none">
      {/* Level Header & Live Telemetry */}
      <div className="flex w-full items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {level.index !== undefined && (
              <span
                className={`font-mono-num rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                  isDark
                    ? 'border-white/15 bg-white/8 text-white/80'
                    : 'border-stone-300/80 bg-white/80 text-stone-600'
                }`}
              >
                #{String(level.index).padStart(2, '0')}
              </span>
            )}
            <h2
              className={`truncate text-lg font-extrabold tracking-tight sm:text-xl ${
                isDark ? 'text-white' : 'text-stone-900'
              }`}
            >
              {level.title}
            </h2>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                isDark ? diffMeta.badgeDark : diffMeta.badgeLight
              }`}
            >
              {diffMeta.label}
            </span>
          </div>
          {level.subtitle && (
            <p className={`mt-0.5 truncate text-xs sm:text-[13px] ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
              {level.subtitle}
            </p>
          )}
        </div>

        {/* Live Timer & Nodes Pill */}
        <div className="flex shrink-0 items-center gap-2">
          <div
            className={`font-mono-num flex flex-col items-end rounded-xl border px-3 py-1.5 ${
              isDark
                ? 'border-white/10 bg-white/[0.04] text-white'
                : 'border-stone-200/90 bg-white/85 text-stone-900 shadow-xs'
            }`}
          >
            <span className="text-sm font-semibold leading-none">{formatTime(elapsedMs)}</span>
            <span className={`mt-1 text-[10px] leading-none ${isDark ? 'text-slate-400' : 'text-stone-400'}`}>
              {bestMs !== undefined ? `Récord ${formatTime(bestMs)}` : `${level.rows}×${level.cols}`}
            </span>
          </div>
        </div>
      </div>

      {/* Progress Rail */}
      <div className="flex w-full items-center gap-3 px-1">
        <div
          className={`relative h-2 flex-1 overflow-hidden rounded-full ${
            isDark ? 'bg-white/10' : 'bg-stone-200/90'
          }`}
        >
          <div
            className="h-full rounded-full transition-all duration-200 ease-out"
            style={{
              width: `${coveragePct}%`,
              background: colors.swatch,
              boxShadow: `0 0 12px ${colors.glow}`,
            }}
          />
        </div>
        <div
          className={`font-mono-num flex shrink-0 items-center gap-2 text-[11px] font-semibold ${
            isDark ? 'text-slate-300' : 'text-stone-600'
          }`}
        >
          <span>
            {path.length}/{totalCells}
          </span>
          <span className={isDark ? 'text-slate-600' : 'text-stone-300'}>•</span>
          <span>
            Nodos {highestVisitedCp}/{level.checkpoints.length}
          </span>
        </div>
      </div>

      {/* Main Board Card */}
      <div
        className={`relative w-full overflow-hidden rounded-[28px] border p-2 transition-shadow duration-300 sm:p-3 ${
          isDark
            ? 'border-white/10 bg-[var(--card)]/95 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.65)]'
            : 'border-stone-200/90 bg-white/95 shadow-[0_24px_55px_-22px_rgba(45,35,20,0.22)]'
        } ${boardShake ? 'animate-board-nudge' : ''}`}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${boardWidth} ${boardHeight}`}
          className="block h-auto w-full touch-none"
          role="application"
          aria-label={`Tablero Threadline ${level.rows} por ${level.cols}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            setHoverCell(null)
            if (isDragging) setIsDragging(false)
          }}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={colors.start} />
              <stop offset="50%" stopColor={colors.mid} />
              <stop offset="100%" stopColor={colors.end} />
            </linearGradient>
            <filter id={glowFilterId} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle board tray background */}
          <rect
            x={BOARD_PAD - 8}
            y={BOARD_PAD - 8}
            width={level.cols * CELL_SIZE + 16}
            height={level.rows * CELL_SIZE + 16}
            rx={22}
            fill={isDark ? 'var(--paper)' : 'var(--chip)'}
            stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(28,25,23,0.06)'}
            strokeWidth={1.5}
          />

          {/* Tactile Cell Tiles */}
          {Array.from({ length: level.rows }).map((_, r) =>
            Array.from({ length: level.cols }).map((__, c) => {
              const key = `${r},${c}`
              const isVisited = visitedSet.has(key)
              const isHovered = hoverCell && hoverCell.row === r && hoverCell.col === c
              const isNextCandidate =
                !solved &&
                !isVisited &&
                isHovered &&
                areAdjacent(currentTip, { row: r, col: c }) &&
                !wallSet.has(wallKey(currentTip, { row: r, col: c }))

              const x = BOARD_PAD + c * CELL_SIZE + 4
              const y = BOARD_PAD + r * CELL_SIZE + 4
              const size = CELL_SIZE - 8

              return (
                <g key={key}>
                  <rect
                    x={x}
                    y={y}
                    width={size}
                    height={size}
                    rx={14}
                    fill={
                      isVisited
                        ? isDark
                          ? 'rgba(255,255,255,0.065)'
                          : 'rgba(255,255,255,0.96)'
                        : isDark
                          ? 'var(--card)'
                          : 'var(--chip)'
                    }
                    stroke={
                      isNextCandidate
                        ? colors.accent
                        : isDark
                          ? 'rgba(255,255,255,0.045)'
                          : 'rgba(28,25,23,0.04)'
                    }
                    strokeWidth={isNextCandidate ? 2.2 : 1}
                    style={{ transition: 'fill 160ms ease, stroke 140ms ease' }}
                  />
                  {/* Soft colored wash for visited cells */}
                  {isVisited && (
                    <rect
                      x={x}
                      y={y}
                      width={size}
                      height={size}
                      rx={14}
                      fill={colors.accent}
                      opacity={isDark ? 0.14 : 0.08}
                    />
                  )}
                  {/* Tiny subtle dot inside empty cells */}
                  {!isVisited && !checkpointMap.has(key) && (
                    <circle
                      cx={BOARD_PAD + c * CELL_SIZE + CELL_SIZE / 2}
                      cy={BOARD_PAD + r * CELL_SIZE + CELL_SIZE / 2}
                      r={isNextCandidate ? 5 : 2.6}
                      fill={
                        isNextCandidate
                          ? colors.accent
                          : isDark
                            ? 'rgba(255,255,255,0.12)'
                            : 'rgba(28,25,23,0.14)'
                      }
                      style={{ transition: 'r 140ms ease, fill 140ms ease' }}
                    />
                  )}
                </g>
              )
            }),
          )}

          {/* Hint Guide Line */}
          {smoothHintD && (
            <path
              d={smoothHintD}
              fill="none"
              stroke={isDark ? '#FDE68A' : '#D97706'}
              strokeWidth={10}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="10 14"
              opacity={0.9}
              className="animate-hint-dash"
            />
          )}

          {/* Continuous Silk Thread Path */}
          {path.length >= 2 && (
            <g>
              {/* Soft ambient shadow */}
              <path
                d={smoothThreadD}
                fill="none"
                stroke={isDark ? 'rgba(0,0,0,0.65)' : 'rgba(28,25,23,0.18)'}
                strokeWidth={32}
                strokeLinecap="round"
                strokeLinejoin="round"
                transform="translate(0, 4)"
              />
              {/* Halo glow */}
              <path
                d={smoothThreadD}
                fill="none"
                stroke={`url(#${gradId})`}
                strokeWidth={34}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={solved ? 0.34 : isDark ? 0.28 : 0.16}
                filter={`url(#${glowFilterId})`}
              />
              {/* Core woven silk thread */}
              <path
                d={smoothThreadD}
                fill="none"
                stroke={`url(#${gradId})`}
                strokeWidth={26}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Delicate center stitch detail */}
              <path
                d={smoothThreadD}
                fill="none"
                stroke="rgba(255,255,255,0.34)"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="1.5 14"
              />
              {/* Victory luminous sweep */}
              {solved && (
                <path
                  d={smoothThreadD}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth={12}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={1}
                  strokeDasharray="0.22 1"
                  className="animate-victory-sweep"
                />
              )}
            </g>
          )}

          {/* Active Thread Tip Bead */}
          {!solved && (
            <g>
              <circle
                cx={finalTipCenter.x}
                cy={finalTipCenter.y}
                r={21}
                fill="none"
                stroke={colors.accent}
                strokeWidth={2.5}
                className="animate-pulse-ring"
              />
              <circle
                cx={finalTipCenter.x}
                cy={finalTipCenter.y}
                r={15}
                fill={`url(#${gradId})`}
                opacity={0.35}
              />
            </g>
          )}

          {/* Walls / Barriers */}
          {level.walls.map((w) => {
            const key = wallKey(w.a, w.b)
            const isHorizontal = w.a.col === w.b.col
            const isFlashing = flashedWall === key

            let x1: number
            let y1: number
            let x2: number
            let y2: number
            if (isHorizontal) {
              const boundaryRow = Math.max(w.a.row, w.b.row)
              y1 = BOARD_PAD + boundaryRow * CELL_SIZE
              y2 = y1
              x1 = BOARD_PAD + w.a.col * CELL_SIZE + 5
              x2 = BOARD_PAD + (w.a.col + 1) * CELL_SIZE - 5
            } else {
              const boundaryCol = Math.max(w.a.col, w.b.col)
              x1 = BOARD_PAD + boundaryCol * CELL_SIZE
              x2 = x1
              y1 = BOARD_PAD + w.a.row * CELL_SIZE + 5
              y2 = BOARD_PAD + (w.a.row + 1) * CELL_SIZE - 5
            }

            return (
              <g key={key}>
                <line
                  x1={x1}
                  y1={y1 + 2}
                  x2={x2}
                  y2={y2 + 2}
                  stroke={isDark ? 'rgba(0,0,0,0.6)' : 'rgba(28,25,23,0.18)'}
                  strokeWidth={isFlashing ? 12 : 10}
                  strokeLinecap="round"
                />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isFlashing ? '#EF4444' : 'var(--ink)'}
                  strokeWidth={isFlashing ? 11 : 8.5}
                  strokeLinecap="round"
                  style={{ transition: 'stroke 150ms ease, stroke-width 150ms ease' }}
                />
              </g>
            )
          })}

          {/* Waypoint Nodes (1..K) */}
          {level.checkpoints.map((cp) => {
            const key = coordKey(cp)
            const center = cellCenter(cp)
            const isVisited = visitedSet.has(key)
            const isNext = !solved && cp.value === nextRequiredCp && !isVisited
            const isStart = cp.value === 1
            const isFinal = cp.value === level.checkpoints.length
            const isFlashing = flashedNode === key
            const isPopping = poppedKey === key

            const fillColor = isFlashing
              ? '#EF4444'
              : isVisited
                ? isDark
                  ? 'var(--paper)'
                  : 'var(--ink)'
                : isDark
                  ? 'var(--card)'
                  : 'var(--card)'

            const textColor = isFlashing
              ? '#FFFFFF'
              : isVisited
                ? '#FFFFFF'
                : 'var(--ink)'

            return (
              <g key={key} className={isPopping ? 'animate-node-pop' : undefined}>
                {isNext && (
                  <circle
                    cx={center.x}
                    cy={center.y}
                    r={24}
                    fill="none"
                    stroke={colors.accent}
                    strokeWidth={3}
                    className="animate-pulse-ring"
                  />
                )}
                {isFinal && !isVisited && (
                  <circle
                    cx={center.x}
                    cy={center.y}
                    r={25}
                    fill="none"
                    stroke={isDark ? 'rgba(255,255,255,0.22)' : 'rgba(28,25,23,0.18)'}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                  />
                )}
                <circle
                  cx={center.x}
                  cy={center.y}
                  r={20.5}
                  fill={fillColor}
                  stroke={
                    isFlashing
                      ? '#FCA5A5'
                      : isStart || isVisited
                        ? '#FFFFFF'
                        : isNext
                          ? colors.accent
                          : isDark
                            ? 'rgba(255,255,255,0.28)'
                            : 'var(--line)'
                  }
                  strokeWidth={isVisited ? 2.8 : isNext ? 3 : 2.2}
                  style={{
                    transition: 'fill 180ms ease, stroke 180ms ease',
                    filter: isVisited ? 'drop-shadow(0 2px 5px rgba(0,0,0,0.22))' : 'drop-shadow(0 2px 3px rgba(0,0,0,0.10))',
                  }}
                />
                <text
                  x={center.x}
                  y={center.y + 1}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={textColor}
                  fontSize={cp.value >= 10 ? 15.5 : 17.5}
                  fontWeight={800}
                  style={{ fontFamily: 'var(--font-sans)', pointerEvents: 'none' }}
                >
                  {cp.value}
                </text>
              </g>
            )
          })}
        </svg>

        {/* Confetti Burst at Final Node */}
        {confetti.length > 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
            {confetti.map((p) => (
              <span
                key={p.id}
                className="animate-confetti absolute rounded-sm"
                style={
                  {
                    width: p.size,
                    height: p.size * 0.65,
                    backgroundColor: p.color,
                    animationDelay: `${p.delay}s`,
                    '--tx': `${p.tx}px`,
                    '--ty': `${p.ty}px`,
                    '--rot': `${p.rot}deg`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        {/* Inline Floating Status Notice */}
        {notice && !solved && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-4">
            <div
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md transition-all ${
                notice.tone === 'warn'
                  ? isDark
                    ? 'border-rose-400/35 bg-rose-950/85 text-rose-200'
                    : 'border-rose-200 bg-rose-50/95 text-rose-700'
                  : isDark
                    ? 'border-amber-400/30 bg-[var(--card)]/90 text-amber-200'
                    : 'border-stone-200 bg-white/95 text-stone-700'
              }`}
            >
              {notice.text}
            </div>
          </div>
        )}

        {/* Victory Overlay Card */}
        {solved && finalStats && (
          <div
            className={`absolute inset-0 flex items-center justify-center p-4 backdrop-blur-[5px] transition-opacity ${
              isDark ? 'bg-[var(--paper)]/72' : 'bg-[var(--paper)]/76'
            }`}
          >
            <div
              className={`w-full max-w-[330px] rounded-3xl border p-6 text-center shadow-2xl ${
                isDark
                  ? 'border-white/15 bg-[var(--card)]/95 text-white'
                  : 'border-stone-200 bg-white text-stone-900'
              }`}
            >
              <div
                className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg"
                style={{ background: colors.swatch, boxShadow: `0 10px 26px ${colors.glow}` }}
              >
                {finalStats.perfect ? <Star className="h-6 w-6 fill-current" /> : <Sparkles className="h-6 w-6" />}
              </div>

              <h3 className="text-xl font-extrabold tracking-tight">
                {finalStats.perfect ? '¡Trazo perfecto!' : '¡Hilo completado!'}
              </h3>
              <p className={`mt-1 text-xs ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                {finalStats.perfect
                  ? 'Sin pistas ni errores. Impecable.'
                  : 'Cubriste todo el tablero en orden.'}
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className={`rounded-2xl p-2.5 ${isDark ? 'bg-white/[0.05]' : 'bg-stone-100/90'}`}>
                  <div className="font-mono-num text-sm font-bold">{formatTime(finalStats.elapsedMs)}</div>
                  <div className={`text-[10px] font-medium ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                    Tiempo
                  </div>
                </div>
                <div className={`rounded-2xl p-2.5 ${isDark ? 'bg-white/[0.05]' : 'bg-stone-100/90'}`}>
                  <div className="font-mono-num text-sm font-bold">{finalStats.moves}</div>
                  <div className={`text-[10px] font-medium ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                    Pasos
                  </div>
                </div>
                <div className={`rounded-2xl p-2.5 ${isDark ? 'bg-white/[0.05]' : 'bg-stone-100/90'}`}>
                  <div className="font-mono-num text-sm font-bold">{finalStats.hintsUsed}</div>
                  <div className={`text-[10px] font-medium ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                    Pistas
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition active:scale-[0.98] ${
                    isDark
                      ? 'border-white/15 bg-white/[0.05] text-slate-200 hover:bg-white/10'
                      : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <RotateCcw className="h-4 w-4" />
                  Repetir
                </button>
                {hasNextLevel && onNextLevel && (
                  <button
                    type="button"
                    onClick={onNextLevel}
                    className="flex flex-[1.4] cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-bold text-white shadow-lg transition hover:brightness-105 active:scale-[0.98]"
                    style={{ background: colors.swatch, boxShadow: `0 10px 22px -6px ${colors.glow}` }}
                  >
                    Siguiente
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Action Toolbar */}
      <div className="grid w-full grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleUndo}
          disabled={path.length <= 1 || solved}
          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
            isDark
              ? 'border-white/10 bg-white/[0.05] text-slate-100 hover:bg-white/10'
              : 'border-stone-200/90 bg-white/90 text-stone-800 shadow-xs hover:bg-white'
          }`}
        >
          <Undo2 className="h-4 w-4" />
          Deshacer
        </button>

        <button
          type="button"
          onClick={handleHint}
          disabled={solved}
          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
            isDark
              ? 'border-amber-400/25 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20'
              : 'border-amber-200/90 bg-amber-50/95 text-amber-800 shadow-xs hover:bg-amber-100/90'
          }`}
        >
          <Lightbulb className="h-4 w-4" />
          Pista
          {hintsUsed > 0 && (
            <span className="font-mono-num rounded-full bg-amber-500/20 px-1.5 text-[11px]">
              {hintsUsed}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={handleReset}
          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition active:scale-[0.98] ${
            isDark
              ? 'border-white/10 bg-white/[0.05] text-slate-100 hover:bg-white/10'
              : 'border-stone-200/90 bg-white/90 text-stone-800 shadow-xs hover:bg-white'
          }`}
        >
          <RotateCcw className="h-4 w-4" />
          Reiniciar
        </button>
      </div>

      {/* Subtle Keyboard & Rules Hint */}
      <div
        className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] ${
          isDark ? 'text-slate-400' : 'text-stone-500'
        }`}
      >
        <span>Arrastra o usa flechas para trazar</span>
        <span className="hidden sm:inline">•</span>
        <span className="hidden sm:inline">
          <kbd className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${isDark ? 'border-white/15 bg-white/5' : 'border-stone-300 bg-white'}`}>
            Z
          </kbd>{' '}
          deshacer ·{' '}
          <kbd className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${isDark ? 'border-white/15 bg-white/5' : 'border-stone-300 bg-white'}`}>
            H
          </kbd>{' '}
          pista ·{' '}
          <kbd className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${isDark ? 'border-white/15 bg-white/5' : 'border-stone-300 bg-white'}`}>
            R
          </kbd>{' '}
          reiniciar
        </span>
      </div>
    </div>
  )
}
