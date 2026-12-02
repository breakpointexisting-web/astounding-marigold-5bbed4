import { Button } from "@/components/ui/button";
import { EmptyState } from "./empty-state";

export function SectionResults({ label, resetLabel = "Réinitialiser les filtres", onReset }: {
  label: string;
  resetLabel?: string;
  onReset?: () => void;
}) {
  return (
    <div className="dispatch-results-summary">
      <p role="status">{label}</p>
      {onReset && <Button type="button" variant="ghost" size="sm" onClick={onReset}>{resetLabel}</Button>}
    </div>
  );
}

export function SectionLoadError({ title, retryLabel = "Réessayer", onRetry }: {
  title: string;
  retryLabel?: string;
  onRetry: () => void;
}) {
  return (
    <div role="alert">
      <EmptyState compact icon="alert" title={title}
        action={<Button type="button" variant="outline" size="sm" onClick={onRetry}>{retryLabel}</Button>} />
    </div>
  );
}
