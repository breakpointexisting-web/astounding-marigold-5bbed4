import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MoroccanPlate } from "@/components/cockpit/pilot/moroccan-plate";

const render = (plate: string) => renderToStaticMarkup(createElement(MoroccanPlate, { plate }));

describe("présentation des plaques", () => {
  it("préserve les zéros et la lettre arabe dans l’ordre d’origine", () => {
    const html = render("00123-ط-1");
    expect(html).toContain('dir="ltr"');
    expect(html).toContain('aria-label="00123, ط, 1"');
    expect(html).toContain(">00123</span><span");
    expect(html).toContain('lang="ar">ط</span><span>1</span>');
  });
  it.each(["24566-1-ط", "08642 N 1", "23456 ب 7"]) ("préserve la valeur brute lorsque le format %s n’est pas reconnu", plate => {
    const html = render(plate);
    expect(html).toContain('dir="ltr"');
    expect(html).toContain(plate);
  });
});
