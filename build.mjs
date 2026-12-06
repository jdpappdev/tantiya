import { build } from 'esbuild';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';

const make = (entry, options) => build({
  entryPoints: ['src/' + entry], bundle: true, write: false, minify: true,
  legalComments: 'inline', target: 'es2022', ...options,
});
const pdfRoot = 'node_modules/pdfjs-dist/';
const pdfAssets = {};
await Promise.all(['cmaps', 'standard_fonts', 'wasm'].map(async folder => {
  const names = (await readdir(pdfRoot + folder)).filter(name =>
    /\.(?:bcmap|ttf|pfb)$/i.test(name) || /^(?:jbig2|openjpeg)\.wasm$/.test(name));
  await Promise.all(names.map(async name => {
    pdfAssets[folder + '/' + name] = (await readFile(pdfRoot + folder + '/' + name)).toString('base64');
  }));
}));
const pdfWorker = await build({
  entryPoints: [pdfRoot + 'build/pdf.worker.min.mjs'], bundle: true, write: false, minify: true,
  platform: 'browser', format: 'iife', globalName: 'pdfjsWorker', target: 'es2022',
});
const [template, script, style] = await Promise.all([
  readFile('src/index.html', 'utf8'),
  make('app.js', {
    format: 'iife', platform: 'browser', loader: { '.svg': 'text', '.png': 'dataurl' },
    define: {
      __PDF_WORKER_SOURCE__: JSON.stringify(pdfWorker.outputFiles[0].text),
      __PDF_ASSETS__: JSON.stringify(Object.fromEntries(Object.keys(pdfAssets).sort().map(key => [key, pdfAssets[key]]))),
    },
  }),
  make('style.css', { loader: { '.woff2': 'dataurl' } }),
]);
const [manrope, pdfmake, excel, lucide] = await Promise.all([
  readFile('node_modules/@fontsource-variable/manrope/LICENSE', 'utf8'),
  readFile('node_modules/pdfmake/LICENSE', 'utf8'),
  readFile('node_modules/exceljs/LICENSE', 'utf8'),
  readFile('src/icons/LUCIDE-LICENSE.txt', 'utf8'),
]);
const roboto = 'Copyright 2011 The Roboto Project Authors (https://github.com/googlefonts/roboto-classic)';
const pdfNotices = await Promise.all([
  'LICENSE', 'cmaps/LICENSE', 'standard_fonts/LICENSE_FOXIT', 'standard_fonts/LICENSE_LIBERATION',
  'wasm/LICENSE_JBIG2', 'wasm/LICENSE_PDFJS_JBIG2', 'wasm/LICENSE_OPENJPEG', 'wasm/LICENSE_PDFJS_OPENJPEG',
].map(async path => 'PDF.js / ' + path + '\n' + await readFile(pdfRoot + path, 'utf8')));
const splaytree = await readFile('node_modules/splaytree/Readme.md', 'utf8');
const geometryNotices = await Promise.all(['polygon-clipping/LICENSE.md', 'robust-predicates/LICENSE'].map(async path =>
  path.split('/')[0] + '\n' + await readFile('node_modules/' + path, 'utf8')));
geometryNotices.push('splaytree\n' + splaytree.slice(splaytree.lastIndexOf('The MIT License (MIT)')));
const notices = ['Manrope and Roboto\n' + roboto + '\n' + manrope, 'pdfmake\n' + pdfmake, 'ExcelJS\n' + excel, 'Lucide\n' + lucide,
  ...pdfNotices, ...geometryNotices].join('\n\n');
await mkdir('dist', { recursive: true });
const html = template
  .replace('<!-- styles -->', () => style.outputFiles[0].text)
  .replace('<!-- application -->', () => script.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
// Keep the deployed file path so existing file-based browser storage is retained.
await writeFile('dist/Tantiya Works.html', html.replace('</html>', () => '<!-- Third-party notices\n' + notices + '\n-->\n</html>'));
