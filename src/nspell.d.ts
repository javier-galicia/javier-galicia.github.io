declare module 'nspell' {
  interface Dictionary {
    aff: string
    dic: string
  }

  interface SpellChecker {
    correct(word: string): boolean
    add(word: string): SpellChecker
  }

  export default function nspell(dictionary: Dictionary): SpellChecker
}
