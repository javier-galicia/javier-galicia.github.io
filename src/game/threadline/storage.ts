import { type PlayerProgress } from './types'

const STORAGE_KEY = 'threadline_progress_v1'

export function getTodayKey(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getYesterdayKey(todayKey: string): string {
  const [y, m, d] = todayKey.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() - 1)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export const DEFAULT_PROGRESS: PlayerProgress = {
  completed: {},
  dailyCompletedDates: [],
  streak: 0,
  lastDailyDate: null,
  totalSolved: 0,
  theme: 'light',
  palette: 'seda',
  soundEnabled: true,
}

export function loadProgress(): PlayerProgress {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_PROGRESS
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      completed: parsed.completed ?? {},
      dailyCompletedDates: Array.isArray(parsed.dailyCompletedDates) ? parsed.dailyCompletedDates : [],
    }
  } catch {
    return DEFAULT_PROGRESS
  }
}

export function saveProgress(progress: PlayerProgress): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
  } catch {
    // Ignore quota/storage errors
  }
}

export function recordLevelCompletion(
  prev: PlayerProgress,
  levelId: string,
  elapsedMs: number,
  perfect: boolean,
  isDaily: boolean,
): PlayerProgress {
  const existing = prev.completed[levelId]
  const bestMs = existing ? Math.min(existing.bestMs, elapsedMs) : elapsedMs
  const wasAlreadySolved = Boolean(existing)

  const nextCompleted = {
    ...prev.completed,
    [levelId]: {
      levelId,
      bestMs,
      perfect: (existing?.perfect ?? false) || perfect,
      completedAt: new Date().toISOString(),
    },
  }

  let streak = prev.streak
  let lastDailyDate = prev.lastDailyDate
  const dailyCompletedDates = [...prev.dailyCompletedDates]

  if (isDaily) {
    const today = getTodayKey()
    if (!dailyCompletedDates.includes(today)) {
      dailyCompletedDates.push(today)
      const yesterday = getYesterdayKey(today)
      streak = prev.lastDailyDate === yesterday ? prev.streak + 1 : 1
      lastDailyDate = today
    }
  }

  return {
    ...prev,
    completed: nextCompleted,
    dailyCompletedDates,
    streak,
    lastDailyDate,
    totalSolved: prev.totalSolved + (wasAlreadySolved ? 0 : 1),
  }
}
