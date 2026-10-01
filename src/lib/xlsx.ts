// =============================================================================
// Générateur .xlsx minimal — SANS DÉPENDANCE externe.
//
// Objectif : produire un classeur Excel (.xlsx) côté serveur, en mémoire,
// pour l'export au modèle du portail Tasrih-Saeq. Le fichier n'est JAMAIS
// écrit sur disque ni stocké : il est renvoyé directement dans la réponse
// HTTP (aucune donnée sensible persistée).
//
// Format : un fichier .xlsx est une archive ZIP (OOXML). Pour éviter toute
// dépendance (jszip / exceljs), cette implémentation :
//   - écrit les entrées ZIP en mode STORED (non compressé) — valide et
//     accepté par Excel, LibreOffice, Google Sheets ;
//   - calcule le CRC32 des entrées ;
//   - utilise des chaînes INLINE (`t="inlineStr"`) : pas de table
//     sharedStrings à maintenir.
// =============================================================================

/** Table CRC32 (polynôme 0xEDB88320, standard ZIP). */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Échappement XML minimal (&, <, >, ", '). */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Référence de cellule Excel : A, B, …, Z, AA, AB, …
 * (index 0 → « A »).
 */
function columnRef(index: number): string {
  let ref = "";
  let n = index;
  while (n >= 0) {
    ref = String.fromCharCode(65 + (n % 26)) + ref;
    n = Math.floor(n / 26) - 1;
  }
  return ref;
}

/** Nom de feuille sûr : 31 caractères max, sans []:*?/\ */
function safeSheetName(name: string): string {
  return (name || "Feuille").replace(/[[\]:*?/\\]/g, " ").slice(0, 31).trim() || "Feuille";
}

/** Une cellule : texte (chaîne) ou nombre. */
export type XlsxCell = string | number;

export interface XlsxSheet {
  name: string;
  /** Lignes de la feuille ; la première est en général la ligne d'en-têtes. */
  rows: XlsxCell[][];
}

/** Concatène des Uint8Array. */
function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
  crc: number;
}

/** En-tête local + données d'une entrée STORED (non compressée). */
function localFileHeader(entry: ZipEntry): Uint8Array {
  const nameBytes = new TextEncoder().encode(entry.name);
  const header = new Uint8Array(30 + nameBytes.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x04034b50, true); // signature « PK\x03\x04 »
  view.setUint16(4, 20, true); // version minimale pour extraire
  view.setUint16(6, 0x0800, true); // flags : nom encodé UTF-8
  view.setUint16(8, 0, true); // méthode : STORED (0)
  view.setUint16(10, 0, true); // heure
  view.setUint16(12, 0x21, true); // date : 1980-01-01 (neutre)
  view.setUint32(14, entry.crc, true);
  view.setUint32(18, entry.data.length, true); // taille compressée
  view.setUint32(22, entry.data.length, true); // taille réelle
  view.setUint16(26, nameBytes.length, true);
  view.setUint16(28, 0, true); // longueur du champ additionnel
  header.set(nameBytes, 30);
  return header;
}

/** Enregistrement du répertoire central d'une entrée. */
function centralDirectoryRecord(entry: ZipEntry, offset: number): Uint8Array {
  const nameBytes = new TextEncoder().encode(entry.name);
  const record = new Uint8Array(46 + nameBytes.length);
  const view = new DataView(record.buffer);
  view.setUint32(0, 0x02014b50, true); // signature « PK\x01\x02 »
  view.setUint16(4, 20, true); // version générée par
  view.setUint16(6, 20, true); // version minimale pour extraire
  view.setUint16(8, 0x0800, true); // flags : UTF-8
  view.setUint16(10, 0, true); // méthode : STORED
  view.setUint16(12, 0, true); // heure
  view.setUint16(14, 0x21, true); // date
  view.setUint32(16, entry.crc, true);
  view.setUint32(20, entry.data.length, true);
  view.setUint32(24, entry.data.length, true);
  view.setUint16(28, nameBytes.length, true);
  view.setUint16(30, 0, true); // champ additionnel
  view.setUint16(32, 0, true); // commentaire
  view.setUint16(34, 0, true); // disque
  view.setUint16(36, 0, true); // attributs internes
  view.setUint32(38, 0, true); // attributs externes
  view.setUint32(42, offset, true); // position de l'en-tête local
  record.set(nameBytes, 46);
  return record;
}

/** Assemble les entrées en une archive ZIP valide (mode STORED). */
function buildZip(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const prepared: ZipEntry[] = entries.map((e) => ({
    name: e.name,
    data: e.data,
    crc: crc32(e.data),
  }));

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let offset = 0;
  for (const entry of prepared) {
    offsets.push(offset);
    const header = localFileHeader(entry);
    chunks.push(header, entry.data);
    offset += header.length + entry.data.length;
  }
  const centralStart = offset;
  for (let i = 0; i < prepared.length; i++) {
    const record = centralDirectoryRecord(prepared[i], offsets[i]);
    chunks.push(record);
    offset += record.length;
  }

  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true); // signature « PK\x05\x06 »
  view.setUint16(4, 0, true); // disque courant
  view.setUint16(6, 0, true); // disque du répertoire
  view.setUint16(8, prepared.length, true); // entrées sur ce disque
  view.setUint16(10, prepared.length, true); // entrées au total
  view.setUint32(12, offset - centralStart, true); // taille du répertoire
  view.setUint32(16, centralStart, true); // position du répertoire
  view.setUint16(20, 0, true); // longueur du commentaire
  chunks.push(end);

  return concat(chunks);
}

/** Feuille XML : chaînes inline, une ligne <row> par tableau de cellules. */
function sheetXml(sheet: XlsxSheet): string {
  const rowsXml = sheet.rows
    .map((row, rowIndex) => {
      const cellsXml = row
        .map((cell, colIndex) => {
          const ref = `${columnRef(colIndex)}${rowIndex + 1}`;
          if (typeof cell === "number" && Number.isFinite(cell)) {
            return `<c r="${ref}"><v>${cell}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
            String(cell ?? "")
          )}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cellsXml}</row>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`;
}

/**
 * Construit un classeur .xlsx (une ou plusieurs feuilles) en mémoire.
 * Retourne les octets du fichier : à renvoyer dans la réponse HTTP, jamais
 * écrit sur disque.
 */
export function buildXlsx(sheets: XlsxSheet[]): Uint8Array {
  const list = sheets.length > 0 ? sheets : [{ name: "Feuille", rows: [] }];
  const encoder = new TextEncoder();

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${list
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${list
    .map(
      (s, i) =>
        `<sheet name="${escapeXml(safeSheetName(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join("")}</sheets></workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join(
      ""
    )}<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  // styles.xml minimal (obligatoire pour un classeur valide) — comprend
  // le style nommé « Normal » attendu par certains lecteurs stricts.
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/></styleSheet>`;

  return buildZip([
    { name: "[Content_Types].xml", data: encoder.encode(contentTypes) },
    { name: "_rels/.rels", data: encoder.encode(rootRels) },
    { name: "xl/workbook.xml", data: encoder.encode(workbook) },
    { name: "xl/_rels/workbook.xml.rels", data: encoder.encode(workbookRels) },
    { name: "xl/styles.xml", data: encoder.encode(styles) },
    ...list.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: encoder.encode(sheetXml(s)),
    })),
  ]);
}
