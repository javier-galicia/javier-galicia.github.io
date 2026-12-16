import type { ReactNode } from 'react'
import blogConfig from '../../blog.config'

type SiteLayoutProps = {
  children: ReactNode
  dark: boolean
  onToggleTheme: () => void
}

export function SiteLayout({ children, dark, onToggleTheme }: SiteLayoutProps) {
  return (
    <div className={`site-shell${dark ? ' dark' : ''}`}>
      <header className="site-header">
        <a className="brand" href={import.meta.env.BASE_URL} aria-label="Ir al inicio">
          <span className="brand-mark" aria-hidden="true">JG<span>.</span></span>
          <span className="brand-name">{blogConfig.title}</span>
        </a>
        <nav className="site-nav" aria-label="Navegación principal">
          <a className={window.location.pathname.replace(/\/+$/, '').endsWith('/wordle') ? '' : 'nav-current'} href={`${import.meta.env.BASE_URL}#publicaciones`}>El blog</a>
          <a href={`${import.meta.env.BASE_URL}#sobre-mi`}>Sobre mí</a>
          <a className={window.location.pathname.replace(/\/+$/, '').endsWith('/wordle') ? 'nav-current' : ''} href={`${import.meta.env.BASE_URL}wordle/`}>Wordle</a>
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
