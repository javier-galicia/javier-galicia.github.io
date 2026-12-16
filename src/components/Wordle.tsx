import { useCallback, useEffect, useMemo, useState } from 'react'
import nspell from 'nspell'
import { wordleWords } from '../data/wordleWords'

type LetterStatus = 'correct' | 'present' | 'absent'
type SpellChecker = ReturnType<typeof nspell>

const WORD_LENGTH = 5
const MAX_GUESSES = 6
const keyboardRows = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM']
const accentedVowels: Record<string, string[]> = {
  a: ['a', 'á'],
  e: ['e', 'é'],
  i: ['i', 'í'],
  o: ['o', 'ó'],
  u: ['u', 'ú', 'ü'],
}

function getRandomWord(exclude?: string) {
  const candidates = exclude ? wordleWords.filter((word) => word !== exclude) : wordleWords
  return candidates[Math.floor(Math.random() * candidates.length)]
}

function isValidWord(word: string, spellChecker: SpellChecker) {
  if (spellChecker.correct(word)) return true

  function checkAccents(index: number, candidate: string): boolean {
    if (index === word.length) return candidate !== word && spellChecker.correct(candidate)

    const letter = word[index]
    const variants = accentedVowels[letter] ?? [letter]
    return variants.some((variant) => checkAccents(index + 1, candidate + variant))
  }

  return checkAccents(0, '')
}

function getStatuses(guess: string, answer: string): LetterStatus[] {
  const statuses: LetterStatus[] = Array(WORD_LENGTH).fill('absent')
  const remaining = answer.split('')

  for (let index = 0; index < WORD_LENGTH; index += 1) {
    if (guess[index] === answer[index]) {
      statuses[index] = 'correct'
      remaining[index] = ''
    }
  }

  for (let index = 0; index < WORD_LENGTH; index += 1) {
    if (statuses[index] === 'correct') continue
    const matchIndex = remaining.indexOf(guess[index])
    if (matchIndex !== -1) {
      statuses[index] = 'present'
      remaining[matchIndex] = ''
    }
  }

  return statuses
}

export default function Wordle() {
  const [solution, setSolution] = useState(getRandomWord)
  const [guesses, setGuesses] = useState<string[]>([])
  const [currentGuess, setCurrentGuess] = useState('')
  const [message, setMessage] = useState('')
  const [spellChecker, setSpellChecker] = useState<SpellChecker | null>(null)
  const won = guesses.at(-1) === solution
  const gameOver = won || guesses.length === MAX_GUESSES

  useEffect(() => {
    document.title = 'Wordle en español — Javier / Tech Notes'
  }, [])

  useEffect(() => {
    let active = true

    async function loadDictionary() {
      try {
        const baseUrl = `${import.meta.env.BASE_URL}wordle-dictionary/`
        const [affResponse, dicResponse] = await Promise.all([
          fetch(`${baseUrl}es.aff`),
          fetch(`${baseUrl}es.dic`),
        ])
        if (!affResponse.ok || !dicResponse.ok) {
          throw new Error('No se pudieron descargar los archivos del diccionario.')
        }

        const [aff, dic] = await Promise.all([affResponse.text(), dicResponse.text()])
        if (active) {
          const checker = nspell({ aff, dic })
          wordleWords.forEach((word) => checker.add(word))
          setSpellChecker(checker)
          setMessage('')
        }
      } catch (error) {
        console.error('No se pudo cargar el diccionario de Wordle.', error)
        if (active) setMessage('No se pudo cargar el diccionario. Recarga la página para intentarlo de nuevo.')
      }
    }

    void loadDictionary()
    return () => {
      active = false
    }
  }, [])

  const addLetter = useCallback((letter: string) => {
    if (!gameOver && currentGuess.length < WORD_LENGTH) {
      setCurrentGuess((value) => value + letter.toLowerCase())
      setMessage('')
    }
  }, [currentGuess, gameOver])

  const submitGuess = useCallback(() => {
    if (gameOver) return
    if (currentGuess.length !== WORD_LENGTH) {
      setMessage('Escribe una palabra de cinco letras.')
      return
    }
    if (!spellChecker) {
      setMessage('El diccionario aún se está cargando.')
      return
    }
    if (guesses.includes(currentGuess)) {
      setMessage('Ya intentaste esa palabra.')
      return
    }
    if (!isValidWord(currentGuess, spellChecker)) {
      setMessage('Esa palabra no está en el diccionario.')
      return
    }

    setGuesses((value) => [...value, currentGuess])
    setCurrentGuess('')
    setMessage('')
  }, [currentGuess, gameOver, guesses, spellChecker])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Enter') {
        if (event.target instanceof HTMLButtonElement) return
        event.preventDefault()
        submitGuess()
      } else if (event.key === 'Backspace') {
        event.preventDefault()
        setCurrentGuess((value) => value.slice(0, -1))
      } else if (/^[a-zñ]$/i.test(event.key)) {
        addLetter(event.key)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [addLetter, submitGuess])

  function startNewGame() {
    setGuesses([])
    setCurrentGuess('')
    setMessage('')
    setSolution((current) => getRandomWord(current))
  }

  const keyboardStatuses = useMemo(() => {
    const priorities: Record<LetterStatus, number> = { absent: 1, present: 2, correct: 3 }
    const letters: Record<string, LetterStatus> = {}
    guesses.forEach((guess) => {
      getStatuses(guess, solution).forEach((status, index) => {
        const letter = guess[index]
        if (!letters[letter] || priorities[status] > priorities[letters[letter]]) {
          letters[letter] = status
        }
      })
    })
    return letters
  }, [guesses, solution])

  return (
    <main className="wordle-page">
      <header className="wordle-heading">
        <p className="eyebrow"><span className="eyebrow-mark" aria-hidden="true" /> UN RETO DE PALABRAS</p>
        <h1>Wordle <span>en español</span></h1>
        <p>Adivina la palabra de cinco letras en seis intentos.</p>
      </header>

      <section className="wordle-game" aria-label="Juego Wordle">
        <div className="wordle-grid" role="grid" aria-label="Intentos">
          {Array.from({ length: MAX_GUESSES }, (_, row) => {
            const guess = guesses[row] ?? (row === guesses.length ? currentGuess : '')
            const statuses = guesses[row] ? getStatuses(guess, solution) : []

            return (
              <div className="wordle-row" role="row" key={row}>
                {Array.from({ length: WORD_LENGTH }, (_, column) => {
                  const letter = guess[column] ?? ''
                  const status = statuses[column]
                  return (
                    <div
                      className={`wordle-tile${letter ? ' has-letter' : ''}${status ? ` is-${status}` : ''}`}
                      role="gridcell"
                      aria-label={status ? `${letter}, ${status}` : letter || 'vacía'}
                      key={column}
                    >
                      {letter}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>

        <p className="wordle-message" role="status" aria-live="polite">
          {won ? '¡Lo lograste! 🎉' : guesses.length === MAX_GUESSES ? `La palabra era ${solution.toLocaleUpperCase('es')}.` : message || (!spellChecker ? 'Cargando diccionario…' : '')}
        </p>

        <div className="wordle-keyboard" aria-label="Teclado">
          {keyboardRows.map((row, index) => (
            <div className="wordle-key-row" key={row}>
              {index === 2 && (
                <button className="wordle-key wordle-action-key" type="button" onClick={submitGuess} disabled={gameOver || !spellChecker}>Enviar</button>
              )}
              {Array.from(row, (letter) => (
                <button
                  className={`wordle-key${keyboardStatuses[letter.toLowerCase()] ? ` is-${keyboardStatuses[letter.toLowerCase()]}` : ''}`}
                  type="button"
                  key={letter}
                  onClick={() => addLetter(letter)}
                  disabled={gameOver}
                  aria-label={letter}
                >
                  {letter}
                </button>
              ))}
              {index === 2 && (
                <button
                  className="wordle-key wordle-action-key"
                  type="button"
                  onClick={() => setCurrentGuess((value) => value.slice(0, -1))}
                  disabled={gameOver}
                  aria-label="Borrar letra"
                >
                  ⌫
                </button>
              )}
            </div>
          ))}
        </div>

        {gameOver && (
          <button className="wordle-replay" type="button" onClick={startNewGame}>Jugar otra vez ↻</button>
        )}
      </section>

      <aside className="wordle-help">
        <h2>Cómo jugar</h2>
        <p>Después de cada intento, los colores te dan una pista:</p>
        <ul>
          <li><span className="wordle-example is-correct">A</span> Está en la palabra y en el lugar correcto.</li>
          <li><span className="wordle-example is-present">A</span> Está en la palabra, pero en otro lugar.</li>
          <li><span className="wordle-example is-absent">A</span> No aparece en la palabra.</li>
        </ul>
      </aside>
    </main>
  )
}
