/** A small Excel (.xlsx) writer: plain sheets of text and numbers, no outside library. */
export interface Sheet {
  name: string;
  rows: (string | number)[][];
}

const escape = (v: string) =>
  v
    // Characters Excel cannot store.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

/** Excel allows 31 characters, no []:*?/\ and no repeats. */
export function sheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const base = raw.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Sheet';
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 31 - String(n).length - 1)} ${n}`;
    used.add(name.toLowerCase());
    return name;
  });
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function sheetXml(rows: Sheet['rows']): string {
  const widths: number[] = [];
  const data = rows
    .map((row, r) => {
      const cells = row.map((value, c) => {
        widths[c] = Math.min(60, Math.max(widths[c] ?? 10, String(value).length + 2));
        const at = `${columnName(c)}${r + 1}`;
        // The first row is bold. Text is stored as text, so it is never run as a formula.
        const style = r === 0 ? ' s="1"' : '';
        if (typeof value === 'number') return Number.isFinite(value) ? `<c r="${at}"${style}><v>${value}</v></c>` : '';
        return `<c r="${at}"${style} t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
      });
      return `<row r="${r + 1}">${cells.join('')}</row>`;
    })
    .join('');
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w ?? 10}" customWidth="1"/>`).join('');
  return `${XML}<worksheet xmlns="${MAIN}">${cols && `<cols>${cols}</cols>`}<sheetData>${data}</sheetData></worksheet>`;
}

function files(sheets: Sheet[]): [string, string][] {
  const names = sheetNames(sheets.map((s) => s.name));
  const each = <T>(make: (name: string, n: number) => T) => names.map((name, i) => make(name, i + 1));
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return [
    [
      '[Content_Types].xml',
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${each((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${type}.worksheet+xml"/>`).join('')}</Types>`,
    ],
    ['_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${each((name, n) => `<sheet name="${escape(name)}" sheetId="${n}" r:id="rId${n}"/>`).join('')}</sheets></workbook>`],
    [
      'xl/_rels/workbook.xml.rels',
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${each((_, n) => `<Relationship Id="rId${n}" Type="${REL}/worksheet" Target="worksheets/sheet${n}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      'xl/styles.xml',
      `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.rows)]),
  ];
}

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** An .xlsx file is a zip archive. The parts are stored without compression. */
export function toXlsx(sheets: Sheet[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const parts: number[][] = [];
  const index: number[][] = [];
  const bytes = (...pairs: [number, 2 | 4][]) => pairs.flatMap(([v, size]) => Array.from({ length: size }, (_, i) => (v >>> (8 * i)) & 0xff));
  let offset = 0;
  const bodies: Uint8Array[] = [];
  for (const [path, content] of files(sheets)) {
    const name = encoder.encode(path);
    const body = encoder.encode(content);
    const crc = crc32(body);
    // Version 20, UTF-8 names, stored, dated 1 January 1980.
    const shared: [number, 2 | 4][] = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [body.length, 4], [body.length, 4], [name.length, 2], [0, 2]];
    const head = [...bytes([0x04034b50, 4], ...shared), ...name];
    index.push([...bytes([0x02014b50, 4], [20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), ...name]);
    parts.push(head);
    bodies.push(body);
    offset += head.length + body.length;
  }
  const directory = index.flat();
  const end = bytes([0x06054b50, 4], [0, 2], [0, 2], [index.length, 2], [index.length, 2], [directory.length, 4], [offset, 4], [0, 2]);
  const out = new Uint8Array(offset + directory.length + end.length);
  let at = 0;
  parts.forEach((head, i) => {
    out.set(head, at);
    out.set(bodies[i]!, at + head.length);
    at += head.length + bodies[i]!.length;
  });
  out.set(directory, at);
  out.set(end, at + directory.length);
  return out;
}
