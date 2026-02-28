#!/usr/bin/env node
/**
 * Build System - German Financial Calculators
 * Assembles standalone HTML pages from modular components.
 */

const fs = require('fs');
const path = require('path');

const DIRS = {
  components: path.join(__dirname, 'components'),
  css: path.join(__dirname, 'css'),
  js: path.join(__dirname, 'js'),
  pages: path.join(__dirname, 'pages'),
  dist: path.join(__dirname, 'dist'),
};

const SITE = {
  domain: 'https://bruttonetto-sigma.vercel.app', // Dominio de staging Vercel temporal, cambiar luego al definitivo
  siteName: 'bruttonettoonline.com',
  year: 2026,
};

// ── Helpers ──────────────────────────────────────────────

function readFile(filepath) {
  return fs.readFileSync(filepath, 'utf8');
}

function getComponent(name) {
  const file = path.join(DIRS.components, `${name}.html`);
  if (!fs.existsSync(file)) {
    console.warn(`⚠ Component not found: ${name}`);
    return ``;
  }
  return readFile(file);
}

// SOLUCIÓN PROBLEMA 4: Carga de CSS Inteligente - Se mueve el bundling principal al final (Main)
function getCSS(layoutName, meta) {
  // Ahora el base CSS está en bundle.css y lo inyectamos por link
  let html = `<link rel="stylesheet" href="/css/bundle.css">\n`;

  // 3. CSS extra si se define en el frontmatter (ej. css: custom.css)
  if (meta.css) {
    let customStyles = '';
    meta.css.split(',').map(s => s.trim()).forEach(file => {
      const filepath = path.join(DIRS.css, file);
      if (fs.existsSync(filepath)) {
        customStyles += `/* ── ${file} ── */\n` + readFile(filepath) + '\n';
      }
    });
    if (customStyles) {
      html += `<style>\n${customStyles}</style>`;
    }
  }
  return html;
}

function getJS(name) {
  const file = path.join(DIRS.js, `${name}.js`);
  if (!fs.existsSync(file)) {
    console.warn(`⚠ JS not found: ${name}`);
    return `/* missing: ${name}.js */`;
  }
  return readFile(file);
}

function parseFrontmatter(content) {
  const normalized = content.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: normalized };
  const meta = {};
  let lastKey = null;
  match[1].split('\n').forEach(line => {
    const colonIndex = line.indexOf(':');
    if (colonIndex > 0 && /^[a-zA-Z_-]+$/.test(line.slice(0, colonIndex).trim())) {
      lastKey = line.slice(0, colonIndex).trim();
      meta[lastKey] = line.slice(colonIndex + 1).trim();
    } else if (lastKey && line.trim()) {
      meta[lastKey] += ' ' + line.trim();
    }
  });
  return { meta, body: match[2] };
}

// ── Template Engine ──────────────────────────────────────

function processTemplate(template, pageMeta, layoutName) {
  let output = template;

  // Replace components recursivamente basados en etiqueta HTML
  // <div data-component="header"></div> o <div data-component="header.html"></div>
  while (output.match(/<div\s+data-component="([^"]+?)(?:\.html)?"><\/div>/i)) {
    output = output.replace(/<div\s+data-component="([^"]+?)(?:\.html)?"><\/div>/ig, (_, name) => getComponent(name));
  }
  // Mantenemos el antiguo por retrocompatibilidad
  while (output.match(/\{\{COMPONENT:(\w+)\}\}/)) {
    output = output.replace(/\{\{COMPONENT:(\w+)\}\}/g, (_, name) => getComponent(name));
  }

  // Replace CSS (Ahora le pasamos el layoutName para cargar css específicos de página)
  output = output.replace(/\{\{CSS\}\}/g, getCSS(layoutName, pageMeta));

  // Replace JS files
  output = output.replace(/\{\{JS:([a-zA-Z0-9_-]+)\}\}/g, (_, name) => getJS(name));

  // Limpiar variables de entorno / SEO
  const safeSlug = (pageMeta.slug || '').replace(/\.html$/, ''); // Asegurar que el slug no tenga .html
  output = output.replace(/\{\{TITLE\}\}/g, pageMeta.title || SITE.siteName);
  output = output.replace(/\{\{META_DESC\}\}/g, pageMeta.description || '');
  output = output.replace(/\{\{SLUG\}\}/g, safeSlug);

  // SOLUCIÓN PROBLEMA 5 (Parte A): Canonical limpio asegurando trailing slash o sin él
  const canonicalUrl = safeSlug === 'index' || safeSlug === '' ? SITE.domain : `${SITE.domain}/${safeSlug}`;
  // Inyección de un <link rel="canonical" href="..."> automático o reemplazo si la plantilla tiene placeholder {{CANONICAL}}
  const canonicalTag = `<link rel="canonical" href="${canonicalUrl}">`;
  if (output.includes('{{CANONICAL}}')) {
    output = output.replace(/\{\{CANONICAL\}\}/g, canonicalUrl);
  } else if (!output.includes('rel="canonical"')) {
    // Inject at the end of head
    output = output.replace('</head>', `  ${canonicalTag}\n</head>`);
  }

  output = output.replace(/\{\{SITE_NAME\}\}/g, SITE.siteName);
  output = output.replace(/\{\{SITE_DOMAIN\}\}/g, SITE.domain);
  output = output.replace(/\{\{YEAR\}\}/g, String(SITE.year));
  output = output.replace(/\{\{CURRENT_YEAR\}\}/g, String(new Date().getFullYear()));

  // Nav active state
  output = output.replace(/\{\{NAV_ACTIVE:(\S+)\}\}/g, (_, slug) => {
    return slug === safeSlug ? 'active' : '';
  });

  // SOLUCIÓN PROBLEMA 5 (Parte B): RegEx Fuerte para internal Links
  output = output.replace(/href="(?!http|\/\/)([^"]+)\.html(#.*)?"/g, (match, p1, hash) => {
    const prefix = p1.startsWith('/') ? '' : '/';
    if (p1 === 'index' || p1 === '/index') return `href="/${hash || ''}"`;
    return `href="${prefix}${p1}${hash || ''}"`;
  });

  // Clean up any unreplaced tokens
  output = output.replace(/\{\{[A-Z_]+(?::\w+)?\}\}/g, '');

  return output;
}

// ── Page Builder ─────────────────────────────────────────

function buildPage(pageFile, srcDir = DIRS.pages, outDir = '') {
  const absolutePath = path.join(srcDir, pageFile);

  // Recursividad si es un directorio (ej/ wiki/)
  const stat = fs.statSync(absolutePath);
  if (stat.isDirectory()) {
    const subPages = fs.readdirSync(absolutePath).filter(f => f.endsWith('.html') || fs.statSync(path.join(absolutePath, f)).isDirectory());
    for (const sub of subPages) {
      buildPage(sub, absolutePath, path.join(outDir, pageFile));
    }
    return;
  }

  const raw = readFile(absolutePath);
  const { meta, body } = parseFrontmatter(raw);

  const layoutName = meta.layout || 'calculator';
  const layout = getComponent(`layout-${layoutName}`);

  let page = layout.replace('{{BODY}}', body);

  // Process all template tags
  page = processTemplate(page, meta, layoutName);

  let outName = meta.slug === 'index' ? 'index.html' : `${meta.slug || path.parse(pageFile).name}.html`;
  // Preservar estructura de carpetas
  if (outDir) {
    outName = path.join(outDir, outName);
  }
  const outPath = path.join(DIRS.dist, outName);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, page);
  console.log(`  ✓ ${outName.replace(/\\/g, '/')} (${(page.length / 1024).toFixed(1)} KB)`);
}

function bundleGlobalCSS() {
  console.log(`  > Bundling CSS...`);
  const coreCSS = ['variables.css', 'base.css', 'components.css', 'calculator.css', 'article.css', 'responsive.css'];
  let combined = '';
  for (const file of coreCSS) {
    const filepath = path.join(DIRS.css, file);
    if (fs.existsSync(filepath)) {
      combined += `/* ── ${file} ── */\n` + readFile(filepath) + '\n';
    }
  }
  const cssDist = path.join(DIRS.dist, 'css');
  fs.mkdirSync(cssDist, { recursive: true });
  fs.writeFileSync(path.join(cssDist, 'bundle.css'), combined);
}

// ── Main ─────────────────────────────────────────────────

function build() {
  console.log('\n🔧 Building Rechner-Online.info...\n');

  if (!fs.existsSync(DIRS.dist)) fs.mkdirSync(DIRS.dist, { recursive: true });

  bundleGlobalCSS();

  // Escanear /pages de forma recursiva
  const items = fs.readdirSync(DIRS.pages);
  const pages = items.filter(f => f.endsWith('.html') || fs.statSync(path.join(DIRS.pages, f)).isDirectory());

  console.log(`  Found ${pages.length} root items (pages/folders)\n`);

  for (const page of pages) {
    try {
      buildPage(page);
    } catch (err) {
      console.error(`  ✗ Error building ${page}: ${err.message}`);
    }
  }

  console.log(`\n✅ Done! ${pages.length} pages built in dist/\n`);
}

build();
