import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

describe("fusion des classes de boutons", () => {
  it("conserve la couleur de danger avec une taille DS", () => {
    expect(cn("text-sm text-danger text-ds-sm")).toBe("text-sm text-danger text-ds-sm");
    expect(cn("text-sm text-ds-sm text-danger")).toBe("text-sm text-ds-sm text-danger");
  });

  it("conserve les tailles DS dans leur propre groupe", () => {
    expect(cn("text-ds-sm text-ds-base")).toBe("text-ds-base");
    expect(cn("text-ds-sm text-xs")).toBe("text-ds-sm text-xs");
    expect(cn("text-xs text-ds-sm")).toBe("text-xs text-ds-sm");
  });

  it("conserve les tailles Tailwind standards et leurs couleurs", () => {
    expect(cn("text-xs text-sm text-danger")).toBe("text-sm text-danger");
    expect(cn("text-sm text-xs")).toBe("text-xs");
  });

  it("conserve les couleurs sémantiques des variantes de boutons compacts", () => {
    const destructive = buttonVariants({ variant: "destructive-outline", size: "sm" });
    expect(destructive).toContain("text-danger");
    expect(destructive).toContain("text-ds-sm");

    const brand = buttonVariants({ variant: "brand", size: "sm" });
    expect(brand).toContain("text-on-brand");
    expect(brand).toContain("text-ds-sm");
  });
});
