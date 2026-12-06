import { costType, costTypes, projectCosting } from './costing.js';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import pdfMake from 'pdfmake/build/pdfmake.js';
import fonts from 'pdfmake/build/vfs_fonts.js';
import { cents, number, php } from './estimate.js';
import { wordmarkForPdf } from './brand.js';
import { revisionLabel } from './revisions.js';
import { clientQuotePricing } from './client-quote.js';

pdfMake.addVirtualFileSystem(fonts);
const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const headings = ['Work item', 'Description', 'Qty', 'Unit', 'Unit rate (PHP)', 'Amount (PHP)', 'Rate source'];
const linesOf = project => project.sections.flatMap(section => section.lines.map(line => ({ ...line, section: section.name })));

const slug = (value, length) => value.replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, length);

function baseName(project, revision) {
  const version = revision ? '-v' + revision.number + '-' + (slug(revision.name, 40) || 'revision') : '';
  return (slug(project.name, 70) || 'project') + '-BOQ' + version;
}

const savedRevision = revision => revisionLabel(revision, revision.number) + ' · Saved ' + revision.date;

export function download(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export async function exportExcel(project, revision) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Tantiya';
  const sheet = workbook.addWorksheet('Bill of quantities', { views: [{ state: 'frozen', ySplit: 5 }] });
  sheet.columns = [25, 39, 15, 12, 21, 21, 61, 18].map(width => ({ width }));
  sheet.mergeCells('A1:G1');
  sheet.getCell('A1').value = 'TANTIYA / BILL OF QUANTITIES';
  sheet.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FF011642' } };
  sheet.getRow(1).height = 27;
  sheet.mergeCells('A2:G2');
  sheet.getCell('A2').value = project.name + (project.location ? ' · ' + project.location : '');
  sheet.getCell('A2').alignment = { wrapText: true, vertical: 'middle' };
  sheet.getRow(2).height = 32;
  sheet.mergeCells('A3:G3');
  sheet.getCell('A3').value = (revision ? savedRevision(revision) : 'Last updated ' + project.updated) + ' · Philippine pesos (PHP)';
  sheet.addRow([]);
  if (revision?.note) {
    sheet.mergeCells('A4:G4');
    sheet.getCell('A4').value = revision.note;
    sheet.getCell('A4').alignment = { wrapText: true, vertical: 'middle' };
    sheet.getRow(4).height = 32;
  }
  styleHeading(sheet.addRow([...headings, "Cost type"]));
  const lines = linesOf(project);
  for (const line of lines) {
    const row = sheet.addRow([line.section, line.name, line.qty, line.unit, line.rate, null, line.source, costType(line)]);
    row.getCell(6).value = { formula: 'ROUND(C' + row.number + '*E' + row.number + ',2)', result: cents(line) / 100 };
    row.getCell(3).numFmt = '#,##0.####';
    row.getCell(5).numFmt = '#,##0.00';
    row.getCell(6).numFmt = '#,##0.00';
    row.alignment = { vertical: 'middle', wrapText: true };
    row.height = 30;
  }
  const end = sheet.lastRow.number;
  sheet.autoFilter = { from: 'A5', to: 'H' + end };
  const first = end + 1;
  const direct = first + costTypes.length;
  const formulas = [
    ...costTypes.map((type, index) => `SUMIF(H6:H${end},A${first + index},F6:F${end})`),
    `SUM(F${first}:F${direct - 1})`,
    `ROUND(F${direct}*${project.overhead ?? 0}/100,2)`,
    `ROUND((F${direct}+F${direct + 1})*${project.markup ?? 0}/100,2)`,
    `SUM(F${direct}:F${direct + 2})`,
  ];
  projectCosting(project).rows.forEach(([label, amount], index) => {
    const row = sheet.addRow([label]);
    sheet.mergeCells(row.number, 1, row.number, 5);
    row.getCell(6).value = { formula: formulas[index], result: amount / 100 };
    row.getCell(6).numFmt = '#,##0.00';
    if (index === formulas.length - 1) styleHeading(row);
  });

  const basis = workbook.addWorksheet('Estimate basis');
  basis.columns = [32, 80, 88].map(width => ({ width }));
  styleHeading(basis.addRow(['Work item', 'Measurements and allowances', 'Method']));
  const wrapWidths = [28, 70, 77];
  for (const section of project.sections) {
    const values = [section.name, section.inputs || 'Manual entry', section.method];
    const row = basis.addRow(values);
    row.alignment = { wrapText: true, vertical: 'top' };
    const lines = values.map((value, index) => value.split('\n').reduce((count, line) =>
      count + Math.max(1, Math.ceil(line.length / wrapWidths[index])), 0));
    row.height = Math.min(409, Math.max(49, Math.max(...lines) * 16 + 8));
  }
  download(await workbook.xlsx.writeBuffer(), baseName(project, revision) + '.xlsx', xlsxType);
}

function styleHeading(row) {
  row.height = 25;
  row.eachCell({ includeEmpty: true }, cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF011642' } };
  });
}

export async function exportPdf(project, revision) {
  const wordmark = await wordmarkForPdf();
  const lines = linesOf(project);
  const entries = lines.map(line => [
    line.section, { stack: [{ text: line.name }, { text: costType(line) + ' · ' + line.source, color: '#465875', fontSize: 7 }] },
    { text: number(line.qty, 4), alignment: 'right' },
    line.unit,
    { text: php(line.rate).slice(1), alignment: 'right' },
    { text: php(cents(line) / 100).slice(1), alignment: 'right' },
  ]);
  const summary = projectCosting(project).rows.map(([label, amount]) => [
    { text: label, colSpan: 5, bold: true }, {}, {}, {}, {},
    { text: php(amount / 100).slice(1), bold: true, alignment: 'right' },
  ]);
  const blob = await pdfBlob({
    info: { title: project.name + ' — Bill of quantities' + (revision ? ' — ' + revisionLabel(revision, revision.number) : ''), author: 'Tantiya' },
    pageSize: 'A4', pageMargins: [36, 35, 36, 42],
    defaultStyle: { fontSize: 9, color: '#182842' },
    footer: (current, pages) => ({ text: 'TANTIYA    /    ' + current + ' of ' + pages, alignment: 'right', margin: [36, 12, 36, 0], fontSize: 8 }),
    content: [
      { image: wordmark, width: 124 },
      { text: 'Bill of quantities', fontSize: 26, bold: true, margin: [0, 8, 0, 4] },
      { text: project.name, fontSize: 15, bold: true },
      { text: [
        [project.location, revision ? savedRevision(revision) : 'Updated ' + project.updated, 'PHP'].filter(Boolean).join('  ·  '),
        ...(revision?.note ? ['\n' + revision.note] : []),
      ], margin: [0, 4, 0, 20] },
      {
        table: {
          headerRows: 1, dontBreakRows: true, widths: [76, '*', 51, 32, 75, 81],
          body: [headings.slice(0, 6).map(text => ({ text, color: 'white', bold: true })), ...entries, ...summary],
        },
        layout: {
          fillColor: (row, node) => row === 0 ? '#011642' : row === node.table.body.length - 1 ? '#fff0cf' : row % 2 === 0 ? '#f0f4f9' : '#ffffff',
          hLineWidth: () => 0, vLineWidth: () => 0, paddingTop: () => 6, paddingBottom: () => 6,
        },
      },
      { text: 'Estimate basis', headlineLevel: 1, fontSize: 14, bold: true, margin: [0, 22, 0, 7] },
      ...project.sections.map(section => ({
        unbreakable: true, margin: [0, 0, 0, 8],
        stack: [{ text: section.name, bold: true }, { text: section.inputs || 'Manual entry' }, ...(section.method ? [{ text: section.method }] : [])],
      })),
    ],
  });
  download(blob, baseName(project, revision) + '.pdf', 'application/pdf');
}

export async function createClientQuotePdf(revision, details) {
  const { estimate } = revision;
  const wordmark = await wordmarkForPdf();
  const { lines, total } = clientQuotePricing(estimate);
  const title = revisionLabel(revision, revision.number);
  const validUntil = new Intl.DateTimeFormat('en-PH', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(details.validUntil));
  const navy = '#011642';
  const muted = '#465875';
  const heading = (text, alignment = 'left') => ({ text, alignment, bold: true, color: '#ffffff' });
  const amount = (cents, bold = false) => ({ text: php(cents / 100).slice(1), alignment: 'right', bold });
  const field = (label, value) => ({
    margin: [0, 0, 0, 9],
    stack: [{ text: label, fontSize: 9, color: muted, bold: true, margin: [0, 0, 0, 3] }, { text: value }],
  });
  const copy = (label, text) => [
    { text: label, fontSize: 13, bold: true, color: navy, margin: [0, 15, 0, 5] },
    { text, lineHeight: 1.25 },
  ];
  const body = [
    [heading('Work item'), heading('Amount (PHP)', 'right')],
    ...lines.map(line => [line.name, amount(line.amount)]),
    [{ text: 'Total quote (PHP)', bold: true }, amount(total, true)],
  ];
  const blob = await pdfBlob({
    info: { title: 'Quote ' + details.quoteNumber + ' — ' + estimate.name, author: 'Tantiya' },
    pageSize: 'A4', pageMargins: [40, 38, 40, 45],
    defaultStyle: { fontSize: 11, color: '#182842' },
    footer: (page, pages) => ({ text: 'TANTIYA   /   ' + page + ' of ' + pages, color: muted, alignment: 'right', margin: [40, 12, 40, 0], fontSize: 8 }),
    content: [
      { image: wordmark, width: 124 },
      { text: 'Quotation', fontSize: 32, bold: true, color: navy, margin: [0, 14, 0, 3] },
      { text: estimate.name, fontSize: 17, bold: true },
      { text: [estimate.location, title].filter(Boolean).join(' · '), color: muted, margin: [0, 4, 0, 19] },
      { columns: [
        { width: '*', stack: [field('Client', details.clientName)] },
        { width: '*', stack: [field('Quote number', details.quoteNumber), field('Valid until', validUntil)] },
      ], columnGap: 18, margin: [0, 0, 0, 10] },
      {
        table: { headerRows: 1, dontBreakRows: true, widths: ['*', 116], body },
        layout: {
          fillColor: row => row === 0 ? navy : row === body.length - 1 ? '#fff0cf' : row % 2 ? '#f0f4f9' : '#ffffff',
          hLineWidth: () => 0, vLineWidth: () => 0,
          paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 7, paddingBottom: () => 7,
        },
      },
      ...copy('Scope of work', details.scope),
      ...(details.exclusions ? copy('Exclusions', details.exclusions) : []),
    ],
  });
  const filename = (slug(estimate.name, 65) || 'project') + '-Quote-v' + revision.number + '-' +
    (slug(details.quoteNumber, 50) || 'quote') + '.pdf';
  return { blob, filename };
}

function pdfBlob(definition) {
  const doc = pdfMake.createPdf(definition);
  return new Promise((resolve, reject) => {
    const stream = doc.getStream();
    const chunks = [];
    stream.on('data', chunk => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(new Blob(chunks, { type: 'application/pdf' })));
    stream.end();
  });
}
