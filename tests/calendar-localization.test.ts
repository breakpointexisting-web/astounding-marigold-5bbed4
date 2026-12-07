import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { arMA, fr } from "react-day-picker/locale";
import { Calendar } from "@/components/ui/calendar";

const month = new Date(2026, 11, 7, 12);
describe("calendrier localisé", () => {
  it("affiche les libellés arabes et la direction RTL", () => {
    const html = renderToStaticMarkup(createElement(Calendar, { locale: arMA, dir: "rtl", defaultMonth: month }));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("اذهب إلى الشهر التالي");
    expect(html).toContain("اذهب إلى الشهر السابق");
    expect(html).toMatch(/دجنبر/);
    expect(html).toContain(">7<");
  });
  it("garde un calendrier grégorien en français", () => {
    const html = renderToStaticMarkup(createElement(Calendar, { locale: fr, dir: "ltr", defaultMonth: month }));
    expect(html).toContain('dir="ltr"');
    expect(html).toMatch(/décembre/i);
    expect(html).toContain(">7<");
  });
});
