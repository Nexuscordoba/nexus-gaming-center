import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const seoConfigPath = path.join(rootDir, 'src', 'seoRoutes.json');

const seoConfig = JSON.parse(fs.readFileSync(seoConfigPath, 'utf8'));
const baseHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(baseHtmlPath)) {
  throw new Error('dist/index.html no existe. Ejecuta vite build antes del prerenderizado.');
}

const baseHtml = fs.readFileSync(baseHtmlPath, 'utf8');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function upsertMetaTag(html, attrName, attrValue, content) {
  const escapedContent = escapeHtml(content);
  const regex = new RegExp(
    `<meta\\s+[^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    'i'
  );
  const replacement = `<meta ${attrName}="${attrValue}" content="${escapedContent}" />`;
  if (regex.test(html)) {
    return html.replace(regex, replacement);
  }
  return html.replace('</head>', `    ${replacement}\n  </head>`);
}

function upsertCanonical(html, canonicalUrl) {
  const escapedUrl = escapeHtml(canonicalUrl);
  const regex = /<link\s+[^>]*rel=["']canonical["'][^>]*>/i;
  const replacement = `<link rel="canonical" href="${escapedUrl}" />`;
  if (regex.test(html)) {
    return html.replace(regex, replacement);
  }
  return html.replace('</head>', `    ${replacement}\n  </head>`);
}

function renderStaticBody(route) {
  const paragraphsHtml = route.paragraphs
    .map((p) => `<p class="text-slate-300 leading-relaxed">${escapeHtml(p)}</p>`)
    .join('\n          ');

  return `
      <div class="min-h-screen bg-[#0b0f17] text-slate-200 flex flex-col">
        <header class="border-b border-white/10 bg-[#0b0f17] px-5 py-4">
          <div class="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
            <a href="/" class="font-bold text-white tracking-wider">NEXUS GAMING CENTER · CAFÉ BAR</a>
            <nav class="flex flex-wrap gap-4 text-sm">
              <a href="/">Inicio</a>
              <a href="/menu-del-dia">Menú del día</a>
              <a href="/guisos">Guisos de la Casa</a>
              <a href="/eventos">Eventos</a>
              <a href="https://escape.nexusgamingcenter.es">Escape Rooms</a>
            </nav>
          </div>
        </header>
        <main class="flex-grow max-w-4xl mx-auto w-full px-5 py-12 space-y-6">
          <h1 class="text-3xl sm:text-5xl font-black text-white">${escapeHtml(route.h1)}</h1>
          ${paragraphsHtml}
          <section class="pt-4 border-t border-white/10 text-sm text-slate-400 space-y-1">
            <p><strong>Café Bar Nexus</strong> · Av. de Chinales 45 (Polígono Chinales), 14007 Córdoba, España</p>
            <p>Horario: Lunes a viernes de 8:00 a 17:00 (sábados y domingos cerrado) · Tel/WhatsApp: 624 26 20 59 · cafeterianexus26@gmail.com</p>
          </section>
        </main>
        <footer class="border-t border-white/10 px-5 py-6 text-xs text-slate-400">
          <div class="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <span>Nexus Córdoba SL · NIF B93887990</span>
            <div class="flex gap-4">
              <a href="/aviso-legal">Aviso Legal</a>
              <a href="/privacidad">Privacidad</a>
              <a href="/cookies">Cookies</a>
            </div>
          </div>
        </footer>
      </div>
    `.trim();
}

for (const route of seoConfig.routes) {
  let html = baseHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(route.title)}</title>`);
  html = upsertMetaTag(html, 'name', 'description', route.description);
  html = upsertCanonical(html, route.canonical);
  html = upsertMetaTag(html, 'property', 'og:title', route.title);
  html = upsertMetaTag(html, 'property', 'og:description', route.description);
  html = upsertMetaTag(html, 'property', 'og:url', route.canonical);
  html = upsertMetaTag(html, 'property', 'og:image', route.ogImage || seoConfig.defaultOgImage);

  const staticContent = renderStaticBody(route);
  html = html.replace('<div id="root"></div>', `<div id="root">${staticContent}</div>`);

  if (route.path === '/eventos') {
    const eventJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: '¡PLAN DE JUEGO! — Café Bar Nexus',
      description: route.description,
      startDate: '2027-01-10T12:00:00+01:00',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      eventStatus: 'https://schema.org/EventScheduled',
      image: [route.ogImage || seoConfig.defaultOgImage],
      location: {
        '@type': 'Place',
        name: 'Café Bar Nexus',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Av. de Chinales 45',
          addressLocality: 'Córdoba',
          postalCode: '14007',
          addressRegion: 'Córdoba',
          addressCountry: 'ES',
        },
      },
      organizer: {
        '@type': 'Organization',
        name: 'Café Bar Nexus · Nexus Córdoba SL',
        url: 'https://www.nexusgamingcenter.es/',
      },
    };
    html = html.replace(
      '</head>',
      `    <script id="jsonld-event" type="application/ld+json">${JSON.stringify(eventJsonLd)}</script>\n  </head>`
    );
  }

  if (route.path === '/') {
    fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf8');
  } else {
    const slug = route.path.replace(/^\/+/, '');
    const targetDir = path.join(distDir, slug);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf8');
  }
}

const todayIso = new Date().toISOString().slice(0, 10);
const sitemapEntries = seoConfig.routes
  .map(
    (route) => `  <url>
    <loc>${escapeHtml(route.canonical)}</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`
  )
  .join('\n');

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries}
</urlset>
`;

fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');
console.log(`Prerendered ${seoConfig.routes.length} routes and generated dist/sitemap.xml (lastmod: ${todayIso}).`);
