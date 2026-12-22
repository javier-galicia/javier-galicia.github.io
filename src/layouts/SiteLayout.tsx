import type { ReactNode } from 'react'
import blogConfig from '../../blog.config'

type SiteLayoutProps = {
  children: ReactNode
  dark: boolean
  onToggleTheme: () => void
}

export function SiteLayout({ children, dark, onToggleTheme }: SiteLayoutProps) {
  const pathname = window.location.pathname.replace(/\/+$/, '')
  const isWordlePage = pathname.endsWith('/wordle')
  const isThreadlinePage = pathname.endsWith('/threadline')

  return (
    <div className={`site-shell${dark ? ' dark' : ''}`}>
      <header className="site-header">
        <a className="brand" href={import.meta.env.BASE_URL} aria-label="Ir al inicio">
          <span className="brand-mark" aria-hidden="true">JG<span>.</span></span>
          <span className="brand-name">{blogConfig.title}</span>
        </a>
        <nav className="site-nav" aria-label="Navegación principal">
          <a className={!isWordlePage && !isThreadlinePage ? 'nav-current' : ''} href={`${import.meta.env.BASE_URL}#publicaciones`}>El blog</a>
          <a className="nav-about" href={`${import.meta.env.BASE_URL}#sobre-mi`}>Sobre mí</a>
          <a className={isWordlePage ? 'nav-current' : ''} href={`${import.meta.env.BASE_URL}wordle/`}>Wordle</a>
          <a className={isThreadlinePage ? 'nav-current' : ''} href={`${import.meta.env.BASE_URL}threadline/`}>Threadline</a>
          {blogConfig.githubUrl && <a className="github-link" href={blogConfig.githubUrl} target="_blank" rel="noreferrer">GitHub <span aria-hidden="true">↗</span></a>}
        </nav>
        <button
          className="theme-toggle"
          type="button"
          aria-label={`Cambiar a tema ${dark ? 'claro' : 'oscuro'}`}
          onClick={onToggleTheme}
        >
          <span aria-hidden="true">{dark ? '☼' : '◐'}</span>
        </button>
      </header>

      {children}

      <footer className="site-footer">
        <a className="brand footer-brand" href={import.meta.env.BASE_URL}>
          <span className="brand-mark" aria-hidden="true">JG<span>.</span></span>
          <span className="brand-name">{blogConfig.title}</span>
        </a>
        <span className="footer-note">Tecnología con impacto. Aprendizaje continuo.</span>
        <a className="back-to-top" href={`${import.meta.env.BASE_URL}#publicaciones`}>Volver arriba ↑</a>
      </footer>
    </div>
  )
}
