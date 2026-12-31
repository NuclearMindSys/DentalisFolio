import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * Lists every static shell file of the built app (dist/) in
 * `dist/template-manifest.json`. The `github-link` Edge Function fetches this
 * manifest from the platform's Pages URL and copies the files into each
 * doctor's own GitHub repository when provisioning his site.
 *
 * Excluded: platform-only files (oauth-github.html), site data (data/*),
 * the SVG source of the OG image, and the manifest itself.
 */
const root = process.cwd();
const dist = join(root, 'dist');
if (!existsSync(dist)) {
  console.error('dist/ not found — run vite build first.');
  process.exit(1);
}

const excluded = new Set([
  'template-manifest.json',
  'data/site.json',
  'oauth-github.html',
  'og-image.svg',
]);

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) files.push(...walk(full));
    else files.push(relative(dist, full).split(sep).join('/'));
  }
  return files;
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const generatedAt = new Date().toISOString();
const files = walk(dist)
  .filter((file) => !excluded.has(file) && !file.startsWith('data/'))
  // The platform portal chunk (auth + dashboard + supabase-js) is never shipped
  // to doctor sites — it is lazy-loaded on the platform deployment only.
  .filter((file) => !/^assets\/PlatformApp-.*\.js$/.test(file))
  .sort();

const manifest = {
  version: `${pkg.version}-${generatedAt.replace(/[-:.TZ]/g, '').slice(0, 14)}`,
  generatedAt,
  files,
};

writeFileSync(join(dist, 'template-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`template-manifest.json written: ${files.length} files (version ${manifest.version})`);
