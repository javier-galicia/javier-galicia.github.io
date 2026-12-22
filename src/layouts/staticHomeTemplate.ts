import blogConfig from '../../blog.config.ts'

export type HomeTemplatePost = {
  slug: string
  title: string
  date: string
  description: string
  tags: string[]
  readingTime: number
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return entities[character]
  })
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}

export function renderStaticHomeTemplate(posts: HomeTemplatePost[], base: string) {
  const postCards = posts.map((post, index) => {
    const href = `${base}posts/${post.slug}/`
    const date = post.date ? `<time datetime="${escapeHtml(post.date)}">${escapeHtml(formatDate(post.date))}</time><span aria-hidden="true">·</span>` : ''
    const tags = post.tags.map((tag) => `<span class="tag-chip">${escapeHtml(tag)}</span>`).join('')

    return `<article class="post-card">
      <div class="post-number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</div>
      <div class="post-card-content">
        <div class="post-meta">${date}<span>${post.readingTime} min de lectura</span></div>
        <h3><a href="${escapeHtml(href)}">${escapeHtml(post.title)}</a></h3>
        <p class="post-description">${escapeHtml(post.description)}</p>
        ${tags ? `<div class="tag-list" aria-label="Temas">${tags}</div>` : ''}
      </div>
      <a class="post-arrow" href="${escapeHtml(href)}" aria-label="Leer ${escapeHtml(post.title)}">↗</a>
    </article>`
  }).join('')

  const gitHubLink = blogConfig.githubUrl
    ? `<a class="github-link" href="${escapeHtml(blogConfig.githubUrl)}" target="_blank" rel="noreferrer">GitHub <span aria-hidden="true">↗</span></a>`
    : ''

  return `<div id="root">
    <div class="site-shell">
      <header class="site-header">
        <a class="brand" href="${escapeHtml(base)}" aria-label="Ir al inicio"><span class="brand-mark" aria-hidden="true">JG<span>.</span></span><span class="brand-name">${escapeHtml(blogConfig.title)}</span></a>
        <nav class="site-nav" aria-label="Navegación principal"><a class="nav-current" href="#publicaciones">El blog</a><a class="nav-about" href="#sobre-mi">Sobre mí</a><a href="${escapeHtml(base)}wordle/">Wordle</a><a href="${escapeHtml(base)}threadline/">Threadline</a>${gitHubLink}</nav>
        <button class="theme-toggle" type="button" aria-label="Cambiar a tema oscuro" data-theme-toggle><span aria-hidden="true">◐</span></button>
      </header>
      <main>
        <section class="hero" aria-labelledby="intro-title">
          <div class="hero-copy">
            <p class="eyebrow"><span class="eyebrow-mark" aria-hidden="true"></span> CUADERNO ABIERTO · TECNOLOGÍA Y CULTURA</p>
            <h1 id="intro-title">Ideas con ruido.<br>Claridad <span>sin ruido.</span></h1>
            <p class="hero-description">${escapeHtml(blogConfig.description)}</p>
            <a class="text-link hero-link" href="#publicaciones">Explorar artículos <span aria-hidden="true">↓</span></a>
          </div>
          <aside class="hero-note" id="sobre-mi" aria-label="Sobre este blog">
            <span class="note-kicker">VOL. 01 <span aria-hidden="true">/</span> NOTAS DE CAMPO</span>
            <div class="note-art" aria-hidden="true"><span class="note-art-ring"></span><span class="note-art-star">✳</span><span class="note-art-word">MAKE<br>SOME<br><i>thing</i></span><span class="note-art-caption">IDEAS EN MOVIMIENTO</span></div>
            <p>Tecnología bien aplicada. Productos mejores. Equipos más humanos.</p>
            <span class="note-signature">— ${escapeHtml(blogConfig.author)}</span>
          </aside>
          <span class="hero-sticker" aria-hidden="true">DESDE<br>LA CALLE</span>
        </section>
        <section class="articles-section" id="publicaciones" aria-labelledby="posts-title">
          <div class="section-heading">
            <div><p class="eyebrow section-eyebrow">LECTURAS, IDEAS Y HALLAZGOS</p><h2 id="posts-title">El archivo <span class="post-count">${posts.length.toString().padStart(2, '0')}</span></h2></div>
            <label class="search-field"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 4 4"></path></svg><input aria-label="Buscar publicaciones" type="search" placeholder="Busca una idea..."><kbd aria-hidden="true">/</kbd></label>
          </div>
          <div class="content-grid">
            <div class="article-feed" aria-live="polite">${postCards || '<div class="empty-state"><span class="empty-mark" aria-hidden="true">✳</span><h3>La primera página está en blanco.</h3><p>Agrega un archivo .md dentro de la carpeta posts/ para publicar.</p></div>'}</div>
            <aside class="sidebar">
              <section class="author-card" aria-labelledby="author-title">
                <div class="author-avatar" aria-hidden="true">${escapeHtml(blogConfig.author.charAt(0).toUpperCase())}</div>
                <p class="eyebrow">QUIÉN ANDA POR AQUÍ</p>
                <h3 id="author-title">${escapeHtml(blogConfig.author)}</h3>
                <p>${escapeHtml(blogConfig.description)}</p>
                <a class="text-link author-link" href="#sobre-mi">Sobre este espacio <span aria-hidden="true">↗</span></a>
              </section>
              <div class="sidebar-stamp" aria-label="Crear, publicar, repetir"><span aria-hidden="true">✳</span><p>CREAR<br>PUBLICAR<br>REPETIR</p></div>
            </aside>
          </div>
        </section>
      </main>
      <footer class="site-footer">
        <a class="brand footer-brand" href="${escapeHtml(base)}"><span class="brand-mark" aria-hidden="true">JG<span>.</span></span><span class="brand-name">${escapeHtml(blogConfig.title)}</span></a>
        <span class="footer-note">Tecnología con impacto. Aprendizaje continuo.</span>
        <a class="back-to-top" href="#publicaciones">Volver arriba ↑</a>
      </footer>
    </div>
  </div>`
}
