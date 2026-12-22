import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { posts } from 'virtual:blog-posts'
import blogConfig from '../blog.config'
import Wordle from './components/Wordle'
import ThreadlineApp from './ThreadlineApp'
import { SiteLayout } from './layouts/SiteLayout'

function formatDate(date: string) {
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}

const POSTS_PER_PAGE = 5

function getPageFromUrl() {
  const value = Number(new URLSearchParams(window.location.search).get('page'))
  return Number.isInteger(value) && value > 0 ? value : 1
}

function App() {
  const [query, setQuery] = useState('')
  const [activeTag, setActiveTag] = useState('')
  const [dark, setDark] = useState(() => localStorage.getItem('blog-theme') === 'dark')
  const [currentPage, setCurrentPage] = useState(getPageFromUrl)
  const isThreadlinePage = window.location.pathname.replace(/\/+$/, '').endsWith('/threadline')

  useLayoutEffect(() => {
    if (isThreadlinePage) {
      document.documentElement.classList.remove('dark')
      return
    }
    document.documentElement.classList.toggle('dark', dark)
  }, [dark, isThreadlinePage])

  const tags = [...new Set(posts.flatMap((post) => post.tags))]
  const visiblePosts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()
    return posts.filter((post) => {
      const matchesQuery = !normalizedQuery || [
        post.title,
        post.description,
        ...post.tags,
      ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery))
      const matchesTag = !activeTag || post.tags.includes(activeTag)
      return matchesQuery && matchesTag
    })
  }, [activeTag, query])

  const totalPages = Math.max(1, Math.ceil(visiblePosts.length / POSTS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedPosts = visiblePosts.slice(
    (safePage - 1) * POSTS_PER_PAGE,
    safePage * POSTS_PER_PAGE,
  )

  useEffect(() => {
    const handlePopState = () => setCurrentPage(getPageFromUrl())
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  function changePage(page: number) {
    const nextPage = Math.min(Math.max(page, 1), totalPages)
    setCurrentPage(nextPage)

    const url = new URL(window.location.href)
    if (nextPage === 1) url.searchParams.delete('page')
    else url.searchParams.set('page', String(nextPage))
    window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`)
  }

  function changeQuery(value: string) {
    setQuery(value)
    setCurrentPage(1)
    const url = new URL(window.location.href)
    url.searchParams.delete('page')
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  }

  function changeTag(tag: string) {
    setActiveTag(activeTag === tag ? '' : tag)
    setCurrentPage(1)
    const url = new URL(window.location.href)
    url.searchParams.delete('page')
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  }

  function clearFilters() {
    setQuery('')
    setActiveTag('')
    setCurrentPage(1)
    const url = new URL(window.location.href)
    url.searchParams.delete('page')
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  }

  function toggleTheme() {
    setDark((value) => {
      const nextValue = !value
      localStorage.setItem('blog-theme', nextValue ? 'dark' : 'light')
      return nextValue
    })
  }

  if (window.location.pathname.replace(/\/+$/, '').endsWith('/wordle')) {
    return (
      <SiteLayout dark={dark} onToggleTheme={toggleTheme}>
        <Wordle />
      </SiteLayout>
    )
  }

  if (isThreadlinePage) {
    return <ThreadlineApp />
  }

  return (
    <SiteLayout dark={dark} onToggleTheme={toggleTheme}>
      <main>
        <section className="hero" aria-labelledby="intro-title">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-mark" aria-hidden="true" /> CUADERNO ABIERTO · TECNOLOGÍA Y CULTURA</p>
            <h1 id="intro-title">Ideas con ruido.<br />Claridad <span>sin ruido.</span></h1>
            <p className="hero-description">
              Notas sobre tecnología, negocio e innovación, desde la trinchera y sin perder
              de vista lo que importa.
            </p>
            <a className="text-link hero-link" href="#publicaciones">
              Explorar artículos <span aria-hidden="true">↓</span>
            </a>
          </div>
          <aside className="hero-note" id="sobre-mi" aria-label="Sobre este blog">
            <span className="note-kicker">VOL. 01 <span aria-hidden="true">/</span> NOTAS DE CAMPO</span>
            <div className="note-art" aria-hidden="true">
              <span className="note-art-ring" />
              <span className="note-art-star">✳</span>
              <span className="note-art-word">MAKE<br />SOME<br /><i>thing</i></span>
              <span className="note-art-caption">IDEAS EN MOVIMIENTO</span>
            </div>
            <p>Tecnología bien aplicada. Productos mejores. Equipos más humanos.</p>
            <span className="note-signature">— {blogConfig.author}</span>
          </aside>
          <span className="hero-sticker" aria-hidden="true">DESDE<br />LA CALLE</span>
        </section>

        <section className="articles-section" id="publicaciones" aria-labelledby="posts-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow section-eyebrow">LECTURAS, IDEAS Y HALLAZGOS</p>
              <h2 id="posts-title">El archivo <span className="post-count">{posts.length.toString().padStart(2, '0')}</span></h2>
            </div>
            <label className="search-field">
              <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.5 15.5 4 4" /></svg>
              <input
                aria-label="Buscar publicaciones"
                type="search"
                placeholder="Busca una idea..."
                value={query}
                onChange={(event) => changeQuery(event.target.value)}
              />
              <kbd aria-hidden="true">/</kbd>
            </label>
          </div>

          <div className="content-grid">
            <div className="article-feed" aria-live="polite">
              {paginatedPosts.map((post, index) => (
                <article className="post-card" key={post.slug}>
                  <div className="post-number" aria-hidden="true">{String((safePage - 1) * POSTS_PER_PAGE + index + 1).padStart(2, '0')}</div>
                  <div className="post-card-content">
                    <div className="post-meta">
                      {post.date && <time dateTime={post.date}>{formatDate(post.date)}</time>}
                      {post.date && <span aria-hidden="true">·</span>}
                      <span>{post.readingTime} min de lectura</span>
                    </div>
                    <h3>
                      <a href={`${import.meta.env.BASE_URL}posts/${post.slug}/`}>{post.title}</a>
                    </h3>
                    <p className="post-description">{post.description}</p>
                    <div className="tag-list" aria-label="Temas">
                      {post.tags.map((tag) => (
                        <button
                          type="button"
                          className={`tag-chip${activeTag === tag ? ' is-active' : ''}`}
                          aria-pressed={activeTag === tag}
                          key={tag}
                          onClick={() => changeTag(tag)}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                  <a className="post-arrow" href={`${import.meta.env.BASE_URL}posts/${post.slug}/`} aria-label={`Leer ${post.title}`}>↗</a>
                </article>
              ))}
              {visiblePosts.length === 0 && (
                <div className="empty-state">
                  <span className="empty-mark" aria-hidden="true">✳</span>
                  <h3>{posts.length === 0 ? 'La primera página está en blanco.' : 'No encontramos esa idea.'}</h3>
                  <p>{posts.length === 0 ? 'Agrega un archivo .md dentro de la carpeta posts/ para publicar.' : 'Prueba con otra búsqueda o quita el filtro seleccionado.'}</p>
                  {(query || activeTag) && <button className="button-secondary" type="button" onClick={clearFilters}>Limpiar filtros</button>}
                </div>
              )}
              {visiblePosts.length > 0 && totalPages > 1 && (
                <nav className="pagination" aria-label="Paginación de artículos">
                  <button type="button" className="page-button" onClick={() => changePage(safePage - 1)} disabled={safePage === 1} aria-label="Página anterior">←</button>
                  {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                    <button
                      type="button"
                      className={`page-button${page === safePage ? ' is-current' : ''}`}
                      key={page}
                      onClick={() => changePage(page)}
                      aria-current={page === safePage ? 'page' : undefined}
                      aria-label={`Ir a la página ${page}`}
                    >
                      {page}
                    </button>
                  ))}
                  <button type="button" className="page-button" onClick={() => changePage(safePage + 1)} disabled={safePage === totalPages} aria-label="Página siguiente">→</button>
                </nav>
              )}
            </div>

            <aside className="sidebar">
              <section className="author-card" aria-labelledby="author-title">
                <div className="author-avatar" aria-hidden="true">{blogConfig.author.charAt(0).toUpperCase()}</div>
                <p className="eyebrow">QUIÉN ANDA POR AQUÍ</p>
                <h3 id="author-title">{blogConfig.author}</h3>
                <p>{blogConfig.description}</p>
                <a className="text-link author-link" href="#sobre-mi">Sobre este espacio <span aria-hidden="true">↗</span></a>
              </section>
              {tags.length > 0 && (
                <section className="topics" aria-labelledby="topics-title">
                  <h3 className="eyebrow" id="topics-title">TEMAS DEL ARCHIVO</h3>
                  <div className="topic-list">
                    {tags.map((tag) => (
                      <button
                        className={`topic-button${activeTag === tag ? ' is-active' : ''}`}
                        key={tag}
                        type="button"
                        aria-pressed={activeTag === tag}
                        onClick={() => changeTag(tag)}
                      >
                        <span>{tag}</span><span className="topic-count">{posts.filter((post) => post.tags.includes(tag)).length}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <div className="sidebar-stamp" aria-label="Crear, publicar, repetir">
                <span aria-hidden="true">✳</span>
                <p>CREAR<br />PUBLICAR<br />REPETIR</p>
              </div>
            </aside>
          </div>
        </section>
      </main>
    </SiteLayout>
  )
}

export default App
