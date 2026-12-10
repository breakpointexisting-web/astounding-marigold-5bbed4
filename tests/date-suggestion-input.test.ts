import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Input } from "@/components/ui/input";

describe("date suggestion", () => {
  it("leaves an empty filter empty and retains its accessible description", () => {
    const html = renderToStaticMarkup(createElement(Input, { type: "date", value: "", readOnly: true, "aria-describedby": "filter-help" }));
    expect(html).toContain('value=""');
    expect(html).toContain('data-date-empty="true"');
    expect(html).toContain('aria-describedby="filter-help ');
    expect(html).toContain("Auj. proposé");
  });

  it("keeps an existing date and required validation without a suggestion", () => {
    const html = renderToStaticMarkup(createElement(Input, { type: "date", name: "expiry", defaultValue: "2028-04-12", required: true }));
    expect(html).toContain('value="2028-04-12"');
    expect(html).toContain('name="expiry"');
    expect(html).toContain('required=""');
    expect(html).not.toContain("Auj. proposé");
  });

  it("does not put a suggested date into an optional form field", () => {
    const html = renderToStaticMarkup(createElement(Input, { type: "date", name: "issueDate" }));
    expect(html).toContain('name="issueDate"');
    expect(html).not.toMatch(/value="\d{4}-\d{2}-\d{2}"/);
    expect(html).toContain("Auj. proposé");
  });
});
