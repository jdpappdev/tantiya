import ExcelJS from 'exceljs/dist/exceljs.min.js';
import pdfMake from 'pdfmake/build/pdfmake.js';
import fonts from 'pdfmake/build/vfs_fonts.js';
import { cents, number, php, total } from './estimate.js';
import logo from './logo.svg';

pdfMake.addVirtualFileSystem(fonts);
const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const headings = ['Work item', 'Description', 'Qty', 'Unit', 'Unit rate (PHP)', 'Amount (PHP)', 'Rate source'];
const linesOf = project => project.sections.flatMap(section => section.lines.map(line => ({ ...line, section: section.name })));

function baseName(project) {
  return (project.name.replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'project') + '-BOQ';
}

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

export async function exportExcel(project) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Tantiya';
  const sheet = workbook.addWorksheet('Bill of quantities', { views: [{ state: 'frozen', ySplit: 5 }] });
  sheet.columns = [25, 39, 15, 12, 21, 21, 61].map(width => ({ width }));
  sheet.mergeCells('A1:G1');
  sheet.getCell('A1').value = 'TANTIYA / BILL OF QUANTITIES';
  sheet.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FF242922' } };
  sheet.getRow(1).height = 27;
  sheet.mergeCells('A2:G2');
  sheet.getCell('A2').value = project.name + (project.location ? ' · ' + project.location : '');
  sheet.getCell('A2').alignment = { wrapText: true, vertical: 'middle' };
  sheet.getRow(2).height = 32;
  sheet.mergeCells('A3:G3');
  sheet.getCell('A3').value = 'Last updated ' + project.updated + ' · Philippine pesos (PHP)';
  sheet.addRow([]);
  styleHeading(sheet.addRow(headings));
  const lines = linesOf(project);
  for (const line of lines) {
    const row = sheet.addRow([line.section, line.name, line.qty, line.unit, line.rate, null, line.source]);
    row.getCell(6).value = { formula: 'ROUND(C' + row.number + '*E' + row.number + ',2)', result: cents(line) / 100 };
    row.getCell(3).numFmt = '#,##0.####';
    row.getCell(5).numFmt = '#,##0.00';
    row.getCell(6).numFmt = '#,##0.00';
    row.alignment = { vertical: 'middle', wrapText: true };
    row.height = 30;
  }
  const last = sheet.addRow(['Estimated total']);
  last.getCell(6).value = { formula: 'SUM(F6:F' + (last.number - 1) + ')', result: total(lines) };
  last.getCell(6).numFmt = '#,##0.00';
  styleHeading(last);
  sheet.autoFilter = { from: 'A5', to: 'G' + (last.number - 1) };

  const basis = workbook.addWorksheet('Estimate basis');
  basis.columns = [32, 80, 88].map(width => ({ width }));
  styleHeading(basis.addRow(['Work item', 'Measurements and allowances', 'Method']));
  for (const section of project.sections) {
    const row = basis.addRow([section.name, section.inputs || 'Manual entry', section.method]);
    row.alignment = { wrapText: true, vertical: 'top' };
    row.height = 49;
  }
  download(await workbook.xlsx.writeBuffer(), baseName(project) + '.xlsx', xlsxType);
}

function styleHeading(row) {
  row.height = 25;
  row.eachCell({ includeEmpty: true }, cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF343E2C' } };
  });
}

export async function exportPdf(project) {
  const lines = linesOf(project);
  const entries = lines.map(line => [
    line.section, { stack: [{ text: line.name }, { text: line.source, color: '#5a6254', fontSize: 7 }] },
    { text: number(line.qty, 4), alignment: 'right' },
    line.unit,
    { text: php(line.rate).slice(1), alignment: 'right' },
    { text: php(cents(line) / 100).slice(1), alignment: 'right' },
  ]);
  const summary = [
    { text: 'Estimated total (PHP)', colSpan: 5, bold: true }, {}, {}, {}, {},
    { text: php(total(lines)).slice(1), bold: true, alignment: 'right' },
  ];
  const doc = pdfMake.createPdf({
    info: { title: project.name + ' — Bill of quantities', author: 'Tantiya' },
    pageSize: 'A4', pageMargins: [36, 35, 36, 42],
    defaultStyle: { fontSize: 9, color: '#252a22' },
    footer: (current, pages) => ({ text: 'TANTIYA    /    ' + current + ' of ' + pages, alignment: 'right', margin: [36, 12, 36, 0], fontSize: 8 }),
    content: [
      { columns: [
        { svg: logo, width: 18 },
        { text: 'TANTIYA', bold: true, color: '#535d40', letterSpacing: 2, margin: [6, 4, 0, 0] },
      ] },
      { text: 'Bill of quantities', fontSize: 26, bold: true, margin: [0, 12, 0, 4] },
      { text: project.name, fontSize: 15, bold: true },
      { text: [project.location, 'Updated ' + project.updated, 'PHP'].filter(Boolean).join('  ·  '), margin: [0, 4, 0, 20] },
      {
        table: {
          headerRows: 1, dontBreakRows: true, widths: [76, '*', 51, 32, 75, 81],
          body: [headings.slice(0, 6).map(text => ({ text, color: 'white', bold: true })), ...entries, summary],
        },
        layout: {
          fillColor: (row, node) => row === 0 ? '#343e2c' : row === node.table.body.length - 1 ? '#e5e7d9' : row % 2 === 0 ? '#f3f2eb' : '#ffffff',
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
  const blob = await new Promise((resolve, reject) => {
    const stream = doc.getStream();
    const chunks = [];
    stream.on('data', chunk => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(new Blob(chunks, { type: 'application/pdf' })));
    stream.end();
  });
  download(blob, baseName(project) + '.pdf', 'application/pdf');
}
