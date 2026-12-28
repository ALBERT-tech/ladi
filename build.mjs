import { build } from 'esbuild';
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { zipSync } from 'fflate';
const read = (path) => readFileSync(path, 'utf8');
mkdirSync('dist', { recursive: true });
await build({
  entryPoints: ['src/app.js', 'src/app.css'],
  outdir: 'dist',
  bundle: true,
  external: ['*.woff2', '*.svg'],
  minify: true,
  format: 'iife',
  target: 'es2021',
});
for (const path of ['index.html', 'app.webmanifest', 'pick.svg']) copyFileSync(path, 'dist/' + path);
const fonts = '@fontsource-variable/manrope';
for (const lang of ['latin', 'cyrillic', 'latin-ext'])
  copyFileSync(
    'node_modules/' + fonts + '/files/manrope-' + lang + '-wght-normal.woff2',
    'dist/' + lang + '.woff2',
  );
writeFileSync(
  'dist/licenses.txt',
  [fonts, '@tombatossals/chords-db', 'fflate', 'lucide']
    .map((x) => x + '\n' + read('node_modules/' + x + '/LICENSE'))
    .join('\n\n') +
    '\n\n' +
    read('SOURCES.md'),
);
const pick = read('pick.svg');
for (const [size, name] of [
  [192, 'icon-192'],
  [512, 'icon-512'],
  [512, 'maskable'],
]) {
  const icon =
    name === 'maskable'
      ? pick
          .replace('0 0 64 64', '-16 -16 96 96')
          .replace('<path', '<rect x="-16" y="-16" width="96" height="96" fill="#fcfbf8"/><path')
      : pick;
  writeFileSync(
    'dist/' + name + '.png',
    new Resvg(icon, { fitTo: { mode: 'width', value: size } }).render().asPng(),
  );
}
const inline = (file, type) =>
  'data:' + type + ';base64,' + readFileSync('dist/' + file).toString('base64');
const style = read('dist/app.css').replace(
  /url\(\.\/([a-z-]+\.woff2)\)/g,
  (_, file) => 'url(' + inline(file, 'font/woff2') + ')',
);
const js = read('dist/app.js').replace(/<\/script/gi, '<\\/script');
const portable = read('index.html')
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]+>/, '')
  .replace(/<link rel="(manifest|apple-touch-icon)".*?>/g, '')
  .replace('<link rel="stylesheet" href="./app.css">', () => '<style>' + style + '</style>')
  .replace(
    '<script src="./app.js" defer></script>',
    () =>
      '<script id="library-pack" type="application/octet-stream"></script><script>' + js + '</script>',
  )
  .replaceAll('./pick.svg', inline('pick.svg', 'image/svg+xml'));
const offlinePage = portable.replace(
  '<body>',
  () =>
    '<body><template id="licenses">' +
    read('dist/licenses.txt').replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
    '</template></body>',
);
writeFileSync('dist/portable.html', offlinePage);
writeFileSync('Лады офлайн.html', offlinePage);
const files = Object.fromEntries(
  readdirSync('dist')
    .filter((f) => f !== 'sw.js' && /^[a-z0-9.-]+$/.test(f))
    .map((f) => [f, readFileSync('dist/' + f)]),
);
const hash = createHash('sha256').update(read('sw.js'));
for (const data of Object.values(files)) hash.update(data);
files['sw.js'] = Buffer.from(
  read('sw.js')
    .replace('__VERSION__', hash.digest('hex').slice(0, 12))
    .replace('__ASSETS__', JSON.stringify(Object.keys(files))),
);
writeFileSync('dist/sw.js', files['sw.js']);
writeFileSync('ladi-web.zip', zipSync(files));
