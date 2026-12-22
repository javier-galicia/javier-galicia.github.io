import blogConfig from '../../blog.config.ts'

export type StaticPostTemplateData = {
  slug: string
  title: string
  date: string
  description: string
  tags: string[]
  readingTime: number
  html: string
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

function getCanonicalUrl(siteUrl: string, pathname: string) {
  return siteUrl ? new URL(pathname, `${siteUrl}/`).toString() : ''
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}

export function renderStaticPostTemplate(
  post: StaticPostTemplateData,
  cssHrefs: string[],
  homeHref: string,
  siteUrl: string,
  previousPost?: StaticPostTemplateData,
  nextPost?: StaticPostTemplateData,
) {
  const postDate = post.date
    ? `<time datetime="${escapeHtml(post.date)}">${escapeHtml(formatDate(post.date))}</time><span class="meta-dot" aria-hidden="true">·</span>`
    : ''
  const tags = post.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')
  const styles = cssHrefs.map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}">`).join('\n    ')
  const description = post.description || blogConfig.description
  const pageUrl = siteUrl ? getCanonicalUrl(siteUrl, `${homeHref}posts/${post.slug}/`) : ''
  const postStructuredData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    inLanguage: 'es',
    ...(pageUrl ? { url: pageUrl } : {}),
    ...(post.date ? { datePublished: post.date } : {}),
    author: {
      '@type': 'Person',
      name: blogConfig.author,
    },
    isPartOf: {
      '@type': 'Blog',
      name: blogConfig.title,
      ...(siteUrl ? { url: getCanonicalUrl(siteUrl, homeHref) } : {}),
    },
  }
  const gitHubLink = blogConfig.githubUrl
    ? `<a class="github-link" href="${escapeHtml(blogConfig.githubUrl)}" target="_blank" rel="noreferrer">GitHub <span aria-hidden="true">↗</span></a>`
    : ''
  const postNavigation = `
        <nav class="post-navigation" aria-label="Navegación entre artículos">
          ${previousPost ? `<a href="${escapeHtml(homeHref)}posts/${escapeHtml(previousPost.slug)}/"><span>← Anterior</span><span>${escapeHtml(previousPost.title)}</span></a>` : '<span></span>'}
          ${nextPost ? `<a href="${escapeHtml(homeHref)}posts/${escapeHtml(nextPost.slug)}/"><span>Siguiente →</span><span>${escapeHtml(nextPost.title)}</span></a>` : ''}
        </nav>`

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="${escapeHtml(description)}">
    <meta name="robots" content="index, follow, max-image-preview:large">
    <meta name="theme-color" content="#f3f0e9">
    <title>${escapeHtml(post.title)} — ${escapeHtml(blogConfig.title)}</title>
    ${pageUrl ? `<link rel="canonical" href="${escapeHtml(pageUrl)}">\n    <meta property="og:url" content="${escapeHtml(pageUrl)}">` : ''}
    <meta property="og:site_name" content="${escapeHtml(blogConfig.title)}">
    <meta property="og:title" content="${escapeHtml(post.title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:type" content="article">
    <meta name="twitter:card" content="summary">
    <script type="application/ld+json">${JSON.stringify(postStructuredData).replace(/</g, '\\u003c')}</script>
    <script>if (localStorage.getItem('blog-theme') === 'dark') document.documentElement.classList.add('dark')</script>
    ${styles}
  </head>
  <body>
    <div class="site-shell">
      <header class="site-header">
        <a class="brand" href="${escapeHtml(homeHref)}" aria-label="Ir al inicio"><span class="brand-mark" aria-hidden="true">JG<span>.</span></span><span class="brand-name">${escapeHtml(blogConfig.title)}</span></a>
        <nav class="site-nav" aria-label="Navegación principal"><a class="nav-current" href="${escapeHtml(homeHref)}#publicaciones">El blog</a><a class="nav-about" href="${escapeHtml(homeHref)}#sobre-mi">Sobre mí</a><a href="${escapeHtml(homeHref)}wordle/">Wordle</a><a href="${escapeHtml(homeHref)}threadline/">Threadline</a>${gitHubLink}</nav>
        <button class="theme-toggle" type="button" aria-label="Cambiar a tema oscuro" data-theme-toggle><span aria-hidden="true">◐</span></button>
      </header>
      <main class="article-page">
        <a class="article-back" href="${escapeHtml(homeHref)}">← Todos los artículos</a>
        <article>
          <header class="article-header">
            <div class="article-meta">${postDate}<span>${post.readingTime} min de lectura</span></div>
            <h1>${escapeHtml(post.title)}</h1>
            ${description ? `<p class="article-description">${escapeHtml(description)}</p>` : ''}
            ${tags ? `<div class="article-tags" aria-label="Temas">${tags}</div>` : ''}
          </header>
          <div class="prose">${post.html}</div>
        </article>
${postNavigation}
        <footer class="post-author">Escrito por ${escapeHtml(blogConfig.author)} · <a href="${escapeHtml(homeHref)}">${escapeHtml(blogConfig.title)}</a></footer>
      </main>
      <footer class="site-footer">
        <a class="brand footer-brand" href="${escapeHtml(homeHref)}"><span class="brand-mark" aria-hidden="true">JG<span>.</span></span><span class="brand-name">${escapeHtml(blogConfig.title)}</span></a>
        <span class="footer-note">Tecnología con impacto. Aprendizaje continuo.</span>
        <a class="back-to-top" href="${escapeHtml(homeHref)}#publicaciones">Volver al blog ↑</a>
      </footer>
    </div>
    <script>
      const themeToggle = document.querySelector('[data-theme-toggle]');
      const updateThemeButton = () => {
        const isDark = document.documentElement.classList.contains('dark');
        themeToggle.setAttribute('aria-label', 'Cambiar a tema ' + (isDark ? 'claro' : 'oscuro'));
        themeToggle.firstElementChild.textContent = isDark ? '☼' : '◐';
      };
      updateThemeButton();
      themeToggle.addEventListener('click', () => {
        const isDark = document.documentElement.classList.toggle('dark');
        localStorage.setItem('blog-theme', isDark ? 'dark' : 'light');
        updateThemeButton();
      });
    </script>
  </body>
</html>`
}
