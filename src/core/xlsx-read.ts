/** Reads the first sheet of an Excel (.xlsx) file into rows of text, without an outside library. */
const BIG = 20 * 1024 * 1024;
const bad = () => new Error('This Excel file could not be read. Save it again as .xlsx or CSV.');

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    // A tiny file can unpack into a huge one.
    if (size > BIG) throw new Error('This Excel file is too large. Split it into smaller files.');
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer());
}

/** Finds the files inside the zip and returns a function that reads one as text. */
function unzip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw bad();
  const found = new Map<string, { method: number; size: number; at: number }>();
  const decoder = new TextDecoder();
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw bad();
    const nameLength = view.getUint16(at + 28, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    found.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), at: view.getUint32(at + 42, true) });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return async (name: string): Promise<string | null> => {
    const file = found.get(name);
    if (!file) return null;
    const start = file.at + 30 + view.getUint16(file.at + 26, true) + view.getUint16(file.at + 28, true);
    const data = bytes.subarray(start, start + file.size);
    if (file.method === 0) return decoder.decode(data);
    if (file.method !== 8) throw bad();
    return decoder.decode(await inflate(data));
  };
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (xml: string) =>
  xml.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (all, code: string) =>
    code[0] === '#' ? String.fromCodePoint(Number(code[1] === 'x' ? `0${code.slice(1)}` : code.slice(1))) : (entities[code] ?? all),
  );
/** All the text inside an element, leaving out pronunciation guides. */
const textOf = (xml: string) =>
  [...xml.replace(/<(?:\w+:)?rPh[\s>][\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => plain(m[1]!)).join('');
const attribute = (tag: string, name: string) => plain(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? '');

function columnIndex(ref: string): number {
  let n = 0;
  for (const letter of /^[A-Z]*/.exec(ref)![0]) n = n * 26 + letter.charCodeAt(0) - 64;
  return n - 1;
}

export async function readXlsx(bytes: Uint8Array): Promise<string[][]> {
  const read = unzip(bytes);
  const book = await read('xl/workbook.xml');
  const links = await read('xl/_rels/workbook.xml.rels');
  const first = /<(?:\w+:)?sheet\s[^>]*>/.exec(book ?? '')?.[0];
  if (!first || !links) throw bad();
  const id = attribute(first, 'r:id');
  const link = [...links.matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((tag) => attribute(tag, 'Id') === id);
  const target = attribute(link ?? '', 'Target');
  const sheet = await read(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  if (sheet === null) throw bad();
  const shared = [...((await read('xl/sharedStrings.xml')) ?? '').matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => textOf(m[1]!));

  const rows: string[][] = [];
  for (const row of sheet.matchAll(/<(?:\w+:)?row(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
    const cells: string[] = [];
    let next = 0;
    for (const cell of (row[1] ?? '').matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const tag = cell[1] ?? '';
      const inner = cell[2] ?? '';
      const ref = attribute(tag, 'r');
      const at = ref ? columnIndex(ref) : next;
      next = at + 1;
      if (at < 0 || at > 200) continue;
      const type = attribute(tag, 't');
      const raw = plain(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(inner)?.[1] ?? '');
      let value = raw;
      if (type === 's') value = shared[Number(raw)] ?? '';
      else if (type === 'inlineStr') value = textOf(inner);
      else if (type === 'b') value = raw === '1' ? 'yes' : 'no';
      else if (type !== 'str' && type !== 'e' && raw !== '' && Number.isFinite(Number(raw))) value = String(Number(Number(raw).toPrecision(15)));
      while (cells.length < at) cells.push('');
      cells[at] = value;
    }
    if (cells.some((v) => v.trim() !== '')) rows.push(cells);
    if (rows.length > 10000) break;
  }
  return rows;
}
