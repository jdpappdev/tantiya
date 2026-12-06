import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const make = (entry, options) => build({
  entryPoints: ['src/' + entry], bundle: true, write: false, minify: true,
  legalComments: 'inline', target: 'es2022', ...options,
});
const [template, script, style] = await Promise.all([
  readFile('src/index.html', 'utf8'),
  make('app.js', { format: 'iife', platform: 'browser', loader: { '.svg': 'text', '.png': 'dataurl' } }),
  make('style.css', { loader: { '.woff2': 'dataurl' } }),
]);
const [manrope, pdfmake, excel, lucide] = await Promise.all([
  readFile('node_modules/@fontsource-variable/manrope/LICENSE', 'utf8'),
  readFile('node_modules/pdfmake/LICENSE', 'utf8'),
  readFile('node_modules/exceljs/LICENSE', 'utf8'),
  readFile('src/icons/LUCIDE-LICENSE.txt', 'utf8'),
]);
const roboto = 'Copyright 2011 The Roboto Project Authors (https://github.com/googlefonts/roboto-classic)';
const notices = ['Manrope and Roboto\n' + roboto + '\n' + manrope, 'pdfmake\n' + pdfmake, 'ExcelJS\n' + excel, 'Lucide\n' + lucide].join('\n\n');
await mkdir('dist', { recursive: true });
const html = template
  .replace('<!-- styles -->', () => style.outputFiles[0].text)
  .replace('<!-- application -->', () => script.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
// Keep the deployed file path so existing file-based browser storage is retained.
await writeFile('dist/Tantiya Works.html', html.replace('</html>', () => '<!-- Third-party notices\n' + notices + '\n-->\n</html>'));
