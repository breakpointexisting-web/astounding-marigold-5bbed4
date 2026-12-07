import type { AgencySettings } from "@/lib/agency";
import { formatDate, formatNumber } from "@/lib/format";
import { COULEURS, creerDocument, MARGE, type Page } from "@/lib/sinistres/pdf-base";

const graphemes = new Intl.Segmenter("ar", { granularity: "grapheme" });

export const formatArabicMoney = (amount: number) => `${formatNumber(amount)} درهم`;

type Cell = { text: string; fraction: number; plate?: boolean };

function wrap(page: Page, text: string, width: number): string[] {
  return page.decouper(text, width).flatMap(line => {
    if (page.largeur(line) <= width) return [line];
    const chunks: string[] = [];
    let chunk = "";
    for (const { segment } of graphemes.segment(line)) {
      if (chunk && page.largeur(chunk + segment) > width) {
        chunks.push(chunk);
        chunk = "";
      }
      chunk += segment;
    }
    return [...chunks, chunk];
  });
}

export function createArabicDocument(title: string, reference: string, agency: AgencySettings) {
  const { page, doc, termine } = creerDocument({
    rtl: true,
    titre: `${title} — ${reference}`,
    auteur: agency.name,
    sujet: title,
  });

  function row(cells: Cell[], heading = false, repeatHeader?: () => void) {
    const prepare = () => heading
      ? page.grasse(12, COULEURS.marqueTexte)
      : page.normale(11);
    prepare();
    const columns = cells.map(({ text, fraction, plate = false }) => {
      const width = page.largeurUtile * fraction;
      return { width, plate, lines: wrap(page, text, width - 16) };
    });
    const lineCount = Math.max(...columns.map(c => c.lines.length));
    for (let offset = 0; offset < lineCount;) {
      const previousPage = doc.page;
      page.verifierPlace(19);
      if (doc.page !== previousPage) repeatHeader?.();
      const available = Math.floor((page.hauteurPage - MARGE - 26 - page.y - 5) / 14);
      const count = Math.min(available, lineCount - offset);
      const height = count * 14 + 5;
      if (heading) doc.rect(MARGE, page.y, page.largeurUtile, height).fill(COULEURS.surface);
      prepare();
      let right = page.largeurPage - MARGE;
      for (const { width, lines, plate } of columns) {
        right -= width;
        lines.slice(offset, offset + count).forEach((line, index) => {
          const y = page.y + 3 + index * 14;
          if (plate) {
            // Shape the Arabic letter on its own so pdfkit cannot reverse the digits.
            const segments = line.split(/(\p{Script=Arabic}+)/u).filter(Boolean);
            let x = right + width - 8 - segments.reduce((total, part) => total + page.largeur(part), 0);
            for (const part of segments) {
              doc.text(part, x, y, { lineBreak: false });
              x += page.largeur(part);
            }
          } else {
            page.ligne(line, right + 8, y, width - 16);
          }
        });
      }
      page.y += height;
      offset += count;
    }
  }

  const line = (text: string) => row([{ text, fraction: 1 }]);
  const section = (label: string) => {
    page.verifierPlace(38);
    row([{ text: label, fraction: 1 }], true);
  };
  function field(label: string, value: string | null | undefined, plate = false) {
    if (value == null || value === "") return;
    row([{ text: label, fraction: 0.35 }, { text: value, fraction: 0.65, plate }]);
  }

  section(title);
  field("المرجع", reference);
  field("وكالة تأجير السيارات", agency.name);
  field("المدينة", agency.city);
  field("الهاتف", agency.phone);
  field("المعرّف الموحد للمقاولة — ICE", agency.ice);
  field("التعريف الضريبي — IF", agency.ifNumber);

  return {
    field,
    line,
    row,
    section,
    signature(clientName: string, date: Date, clientImage?: Buffer, agencySigner?: string, agencyImage?: Buffer) {
      page.verifierPlace(152);
      section("التوقيعات");
      const width = page.largeurUtile / 2;
      for (const x of [MARGE, MARGE + width]) {
        doc.rect(x + 3, page.y + 2, width - 6, 82).stroke(COULEURS.bordure);
      }
      row([
        { text: "توقيع الزبون", fraction: 0.5 },
        { text: "ختم الوكالة", fraction: 0.5 },
      ]);
      for (const [index, image] of [agencyImage, clientImage].entries()) {
        if (!image) continue;
        try {
          doc.image(image, MARGE + index * width + (width - 150) / 2, page.y + 5, { fit: [150, 50] });
        } catch {
          // An unreadable legacy image must not prevent delivery of the document.
        }
      }
      page.y += 65;
      field("اسم الموقّع", clientName);
      field("التاريخ", formatDate(date));
      field("ممثل الوكالة", agencySigner);
    },
    finish() {
      doc.end();
      return termine;
    },
  };
}
