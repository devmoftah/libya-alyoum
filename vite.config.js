import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const walk = dir => readdirSync(dir).flatMap(n => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

// Writes sw.js after the build: every file of the app is stored on the phone,
// so it opens and works without internet, and a new build replaces the old one.
function offline() {
  let out;
  return {
    name: 'offline',
    apply: 'build',
    configResolved(c) { out = c.build.outDir; },
    closeBundle() {
      const files = walk(out).map(p => relative(out, p).replaceAll('\\', '/')).filter(f => f !== 'sw.js' && !f.startsWith('.'));
      const h = createHash('sha256');
      for (const f of files.sort()) h.update(f).update(readFileSync(join(out, f)));
      const sw = readFileSync('src/sw.template.js', 'utf8')
        .replace('__VERSION__', h.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files.filter(f => f !== 'index.html')));
      writeFileSync(join(out, 'sw.js'), sw);
      writeFileSync(join(out, '.nojekyll'), '');
    },
  };
}

export default defineConfig({
  base: './',                       // works under any address, e.g. /libya-alyoum/
  plugins: [react(), offline()],
  build: { outDir: 'docs', target: 'safari16.4', chunkSizeWarningLimit: 2000 },
});
