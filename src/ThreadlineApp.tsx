import { useEffect, useMemo, useState } from 'react'
import {
  Calendar,
  Check,
  Flame,
  Infinity as InfinityIcon,
  Layers,
  Shuffle,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { ThreadlineGame } from './components/ThreadlineGame'
import { SiteLayout } from './layouts/SiteLayout'
import {
  CAMPAIGN_LEVELS,
  DIFFICULTY_META,
  generateCustomPuzzle,
  generateDailyPuzzle,
} from './game/threadline/generator'
import {
  getTodayKey,
  loadProgress,
  recordLevelCompletion,
  saveProgress,
} from './game/threadline/storage'
import {
  type GameMode,
  type LevelCompletePayload,
  type PlayerProgress,
  type PuzzleLevel,
  THREAD_PALETTES,
  type ThreadPaletteId,
} from './game/threadline/types'

function formatMiniTime(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const PALETTE_LIST: ThreadPaletteId[] = ['seda', 'oceano', 'bosque', 'ambar']

export function ThreadlineApp() {
  const [progress, setProgress] = useState<PlayerProgress>(() => ({
    ...loadProgress(),
    theme: localStorage.getItem('blog-theme') === 'dark' ? 'dark' : 'light',
  }))
  const [mode, setMode] = useState<GameMode>('campaign')
  const [campaignIdx, setCampaignIdx] = useState<number>(() => {
    const saved = loadProgress()
    const firstUnsolved = CAMPAIGN_LEVELS.findIndex((lvl) => !saved.completed[lvl.id])
    return firstUnsolved === -1 ? 0 : firstUnsolved
  })

  // Daily puzzle
  const todayKey = useMemo(() => getTodayKey(), [])
  const dailyPuzzle = useMemo(() => generateDailyPuzzle(todayKey), [todayKey])

  // Endless/free mode state
  const [freeSize, setFreeSize] = useState<number>(6)
  const [freeWalls, setFreeWalls] = useState<boolean>(true)
  const [freeNonce, setFreeNonce] = useState<string>(() => String(Date.now()))
  const freePuzzle = useMemo(
    () => generateCustomPuzzle(freeSize, freeWalls, freeNonce),
    [freeSize, freeWalls, freeNonce],
  )

  const isDark = progress.theme === 'dark'
  const palette = THREAD_PALETTES[progress.palette]

  useEffect(() => {
    saveProgress(progress)
    localStorage.setItem('blog-theme', progress.theme)
  }, [progress])

  const activeLevel: PuzzleLevel =
    mode === 'campaign'
      ? CAMPAIGN_LEVELS[campaignIdx]
      : mode === 'daily'
        ? dailyPuzzle
        : freePuzzle

  const activeRecord = progress.completed[activeLevel.id]
  const isDailySolvedToday = progress.dailyCompletedDates.includes(todayKey)
  const campaignSolvedCount = CAMPAIGN_LEVELS.filter((l) => Boolean(progress.completed[l.id])).length

  const handleComplete = (payload: LevelCompletePayload) => {
    setProgress((prev) =>
      recordLevelCompletion(prev, activeLevel.id, payload.elapsedMs, payload.perfect, mode === 'daily'),
    )
  }

  const handleNextLevel = () => {
    if (mode === 'campaign') {
      if (campaignIdx < CAMPAIGN_LEVELS.length - 1) {
        setCampaignIdx((i) => i + 1)
      } else {
        setMode('daily')
      }
    } else if (mode === 'endless') {
      setFreeNonce(`${Date.now()}-${Math.floor(Math.random() * 10000)}`)
    }
  }

  const toggleTheme = () => {
    setProgress((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))
  }

  const toggleSound = () => {
    setProgress((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
  }

  const selectPalette = (id: ThreadPaletteId) => {
    setProgress((prev) => ({ ...prev, palette: id }))
  }

  return (
    <SiteLayout dark={isDark} onToggleTheme={toggleTheme}>
      <div className={`threadline-app surface-paper min-h-dvh w-full transition-colors duration-300${isDark ? ' dark' : ''}`}>
      {/* Top Bar */}
      <header
        className={`sticky top-0 z-20 border-b backdrop-blur-md transition-colors ${
          isDark
            ? 'border-white/8 bg-[var(--paper)]/80 text-white'
            : 'border-stone-200/80 bg-[var(--paper)]/82 text-stone-900'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand Logo */}
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl shadow-md"
              style={{ background: palette.swatch, boxShadow: `0 6px 18px -6px ${palette.glow}` }}
            >
              <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none">
                <path
                  d="M6 21V11.5C6 8.46 8.46 6 11.5 6C14.54 6 17 8.46 17 11.5V16.5C17 19.54 19.46 22 22.5 22H23"
                  stroke="#FFFFFF"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <circle cx="6" cy="21" r="2.7" fill="#FFFFFF" />
                <circle cx="22.5" cy="22" r="2.7" fill="#FFFFFF" />
              </svg>
            </div>
            <div>
              <div className="text-base font-extrabold leading-none tracking-tight">Threadline</div>
              <div className={`mt-0.5 text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                Puzle de camino único
              </div>
            </div>
          </div>

          {/* Right Utilities */}
          <div className="flex items-center gap-2">
            {/* Streak badge */}
            <div
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold sm:flex ${
                isDark
                  ? 'border-white/10 bg-white/[0.05] text-amber-300'
                  : 'border-stone-200 bg-white/85 text-amber-700'
              }`}
              title="Racha diaria"
            >
              <Flame className="h-3.5 w-3.5 fill-current" />
              <span className="font-mono-num">{progress.streak}</span>
            </div>

            {/* Thread Palette Dots */}
            <div
              className={`flex items-center gap-1.5 rounded-full border px-2 py-1.5 ${
                isDark ? 'border-white/10 bg-white/[0.04]' : 'border-stone-200/90 bg-white/85'
              }`}
              aria-label="Color del hilo"
            >
              {PALETTE_LIST.map((id) => {
                const p = THREAD_PALETTES[id]
                const active = progress.palette === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectPalette(id)}
                    title={p.label}
                    className={`h-4 w-4 cursor-pointer rounded-full transition ${
                      active
                        ? 'scale-110 ring-2 ring-offset-1 ' + (isDark ? 'ring-white ring-offset-[var(--card)]' : 'ring-stone-800 ring-offset-white')
                        : 'opacity-70 hover:opacity-100'
                    }`}
                    style={{ background: p.swatch }}
                  />
                )
              })}
            </div>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={toggleSound}
              aria-label={progress.soundEnabled ? 'Silenciar sonido' : 'Activar sonido'}
              className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition active:scale-95 ${
                isDark
                  ? 'border-white/10 bg-white/[0.05] text-slate-200 hover:bg-white/10'
                  : 'border-stone-200 bg-white/85 text-stone-700 hover:bg-white'
              }`}
            >
              {progress.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 opacity-60" />}
            </button>

          </div>
        </div>
      </header>

      {/* Main Content Layout */}
      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_320px] lg:items-start lg:gap-8 lg:py-8">
        {/* Left: Game Stage */}
        <section className="flex flex-col items-center">
          {/* Mode Switcher */}
          <div
            className={`mb-5 inline-flex items-center gap-1 rounded-2xl border p-1 ${
              isDark
                ? 'border-white/10 bg-white/[0.04]'
                : 'border-stone-200/90 bg-white/80 shadow-xs'
            }`}
          >
            {(
              [
                { id: 'campaign', label: 'Campaña', icon: Layers },
                { id: 'daily', label: 'Diario', icon: Calendar },
                { id: 'endless', label: 'Libre', icon: InfinityIcon },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = mode === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                    active
                      ? 'text-white shadow-sm'
                      : isDark
                        ? 'text-slate-400 hover:text-white'
                        : 'text-stone-600 hover:text-stone-900'
                  }`}
                  style={active ? { background: palette.swatch } : undefined}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                  {id === 'daily' && isDailySolvedToday && !active && (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  )}
                </button>
              )
            })}
          </div>

          <ThreadlineGame
            level={activeLevel}
            theme={progress.theme}
            palette={progress.palette}
            soundEnabled={progress.soundEnabled}
            bestMs={activeRecord?.bestMs}
            alreadyCompleted={Boolean(activeRecord)}
            onComplete={handleComplete}
            hasNextLevel={
              mode === 'campaign'
                ? campaignIdx < CAMPAIGN_LEVELS.length - 1
                : mode === 'endless'
            }
            onNextLevel={handleNextLevel}
          />
        </section>

        {/* Right: Mode Panel */}
        <aside className="flex flex-col gap-4">
          {mode === 'campaign' && (
            <div
              className={`rounded-3xl border p-5 ${
                isDark
                  ? 'border-white/10 bg-[var(--card)]/90 text-white'
                  : 'border-stone-200/90 bg-white/90 text-stone-900 shadow-xs'
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-extrabold tracking-tight">Niveles de campaña</h3>
                <span className={`font-mono-num text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                  {campaignSolvedCount}/{CAMPAIGN_LEVELS.length}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {CAMPAIGN_LEVELS.map((lvl, idx) => {
                  const rec = progress.completed[lvl.id]
                  const isCurrent = idx === campaignIdx
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setCampaignIdx(idx)}
                      className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border py-2.5 transition active:scale-95 ${
                        isCurrent
                          ? 'border-transparent text-white shadow-md'
                          : rec
                            ? isDark
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/15'
                              : 'border-emerald-200 bg-emerald-50/90 text-emerald-800 hover:bg-emerald-100'
                            : isDark
                              ? 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                              : 'border-stone-200 bg-stone-50/80 text-stone-700 hover:bg-stone-100'
                      }`}
                      style={
                        isCurrent
                          ? { background: palette.swatch, boxShadow: `0 6px 16px -6px ${palette.glow}` }
                          : undefined
                      }
                      title={`${lvl.title} (${lvl.rows}×${lvl.cols})`}
                    >
                      <span className="font-mono-num text-sm font-extrabold leading-none">{lvl.index}</span>
                      <span
                        className={`mt-1 text-[10px] leading-none ${
                          isCurrent ? 'text-white/85' : isDark ? 'text-slate-400' : 'text-stone-500'
                        }`}
                      >
                        {lvl.rows}×{lvl.cols}
                      </span>
                      {rec?.perfect && (
                        <Star
                          className={`absolute top-1 right-1 h-2.5 w-2.5 fill-current ${
                            isCurrent ? 'text-amber-200' : 'text-amber-500'
                          }`}
                        />
                      )}
                      {rec && !rec.perfect && (
                        <Check
                          className={`absolute top-1 right-1 h-2.5 w-2.5 ${
                            isCurrent ? 'text-white' : 'text-emerald-500'
                          }`}
                        />
                      )}
                    </button>
                  )
                })}
              </div>

              {/* Active Level Record Info */}
              <div
                className={`mt-4 flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs ${
                  isDark ? 'bg-white/[0.04] text-slate-300' : 'bg-stone-100/90 text-stone-600'
                }`}
              >
                <span className="font-semibold">{activeLevel.title}</span>
                <span className="font-mono-num">
                  {activeRecord ? formatMiniTime(activeRecord.bestMs) : DIFFICULTY_META[activeLevel.difficulty].label}
                </span>
              </div>
            </div>
          )}

          {mode === 'daily' && (
            <div
              className={`rounded-3xl border p-5 ${
                isDark
                  ? 'border-white/10 bg-[var(--card)]/90 text-white'
                  : 'border-stone-200/90 bg-white/90 text-stone-900 shadow-xs'
              }`}
            >
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4" style={{ color: palette.accent }} />
                <h3 className="text-sm font-extrabold">Desafío de hoy</h3>
              </div>
              <p className={`mt-1 text-xs capitalize ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                {dailyPuzzle.subtitle}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className={`rounded-2xl p-3 ${isDark ? 'bg-white/[0.04]' : 'bg-stone-100/90'}`}>
                  <div className="flex items-center gap-1 text-amber-500">
                    <Flame className="h-4 w-4 fill-current" />
                    <span className="font-mono-num text-lg font-extrabold">{progress.streak}</span>
                  </div>
                  <div className={`mt-0.5 text-[11px] ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                    Racha diaria
                  </div>
                </div>
                <div className={`rounded-2xl p-3 ${isDark ? 'bg-white/[0.04]' : 'bg-stone-100/90'}`}>
                  <div className="font-mono-num text-lg font-extrabold">
                    {isDailySolvedToday ? 'Listo' : `${dailyPuzzle.rows}×${dailyPuzzle.cols}`}
                  </div>
                  <div className={`mt-0.5 text-[11px] ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                    {isDailySolvedToday ? 'Completado hoy' : 'Tamaño'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {mode === 'endless' && (
            <div
              className={`rounded-3xl border p-5 ${
                isDark
                  ? 'border-white/10 bg-[var(--card)]/90 text-white'
                  : 'border-stone-200/90 bg-white/90 text-stone-900 shadow-xs'
              }`}
            >
              <h3 className="text-sm font-extrabold tracking-tight">Generador libre</h3>
              <p className={`mt-1 text-xs ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                Cada tablero tiene solución hamiltoniana garantizada.
              </p>

              <div className="mt-4">
                <div className={`mb-2 text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-stone-500'}`}>
                  Tamaño de cuadrícula
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[4, 5, 6, 7, 8].map((s) => {
                    const active = freeSize === s
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setFreeSize(s)
                          setFreeNonce(`${Date.now()}-${s}`)
                        }}
                        className={`font-mono-num cursor-pointer rounded-xl border py-2 text-xs font-bold transition ${
                          active
                            ? 'border-transparent text-white shadow-sm'
                            : isDark
                              ? 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                              : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                        }`}
                        style={active ? { background: palette.swatch } : undefined}
                      >
                        {s}×{s}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs font-semibold">Incluir barreras</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={freeWalls}
                  onClick={() => {
                    setFreeWalls((w) => !w)
                    setFreeNonce(`${Date.now()}-toggle`)
                  }}
                  className={`relative h-6 w-11 cursor-pointer rounded-full transition ${
                    freeWalls ? '' : isDark ? 'bg-white/15' : 'bg-stone-300'
                  }`}
                  style={freeWalls ? { background: palette.accent } : undefined}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      freeWalls ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFreeNonce(`${Date.now()}-${Math.floor(Math.random() * 10000)}`)}
                className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:brightness-105 active:scale-[0.98]"
                style={{ background: palette.swatch, boxShadow: `0 10px 22px -8px ${palette.glow}` }}
              >
                <Shuffle className="h-4 w-4" />
                Nuevo puzle
              </button>
            </div>
          )}

          {/* Rules Card */}
          <div
            className={`rounded-3xl border p-5 ${
              isDark
                ? 'border-white/10 bg-[var(--card)]/90 text-slate-300'
                : 'border-stone-200/90 bg-white/90 text-stone-600 shadow-xs'
            }`}
          >
            <h3 className={`mb-2.5 text-sm font-extrabold ${isDark ? 'text-white' : 'text-stone-900'}`}>
              Cómo jugar
            </h3>
            <ul className="space-y-2 text-xs leading-relaxed">
              <li className="flex gap-2">
                <span className="font-mono-num font-bold" style={{ color: palette.accent }}>
                  01
                </span>
                <span>
                  Traza un <strong className={isDark ? 'text-white' : 'text-stone-900'}>hilo continuo</strong> desde el nodo 1 pasando por los números en orden.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono-num font-bold" style={{ color: palette.accent }}>
                  02
                </span>
                <span>
                  Cubre <strong className={isDark ? 'text-white' : 'text-stone-900'}>todas las casillas</strong> del tablero sin cruzarte ni atravesar barreras.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono-num font-bold" style={{ color: palette.accent }}>
                  03
                </span>
                <span>
                  Arrastra hacia atrás o pulsa una casilla anterior del hilo para rebobinar.
                </span>
              </li>
            </ul>

            <div
              className={`mt-4 flex items-center justify-between border-t pt-3 text-xs ${
                isDark ? 'border-white/10' : 'border-stone-200/80'
              }`}
            >
              <span>Puzles resueltos</span>
              <span className={`font-mono-num font-bold ${isDark ? 'text-white' : 'text-stone-900'}`}>
                {progress.totalSolved}
              </span>
            </div>
          </div>
        </aside>
      </main>
      </div>
    </SiteLayout>
  )
}

export default ThreadlineApp
