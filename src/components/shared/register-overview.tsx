import type { ReactNode } from "react";

/** Visual structure shared by the registers; each view supplies its own figures. */
export function RegisterOverview({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="register-overview" aria-label={title}>
    <div className="register-overview-heading">
      <h2>{title}</h2>
      {description && <p>{description}</p>}
    </div>
    {children}
  </section>;
}
