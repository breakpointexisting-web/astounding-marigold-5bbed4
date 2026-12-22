"use client";

import { useId, useRef, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function WorkspacePageHeader({ title, category, count, description, actions, aside, className, actionsClassName }: {
  title: ReactNode;
  category?: ReactNode;
  count?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  aside?: ReactNode;
  className?: string;
  actionsClassName?: string;
}) {
  return (
    <header className={cn("workspace-page-header", className)}>
      <div className="workspace-page-identity">
        {category && <div className="workspace-category">{category}</div>}
        <h1>{title}</h1>
        {count != null && <span className="workspace-count">{count}</span>}
        {description && <div className="workspace-description">{description}</div>}
      </div>
      {aside}
      {actions && <div className={cn("workspace-header-actions", actionsClassName)}>{actions}</div>}
    </header>
  );
}

type WorkspaceMetric = {
  id: string;
  label: ReactNode;
  value: ReactNode;
  tone?: "neutral" | "success" | "info" | "warning" | "danger";
  selected?: boolean;
  onSelect?: () => void;
  description?: string;
  note?: ReactNode;
};

export function WorkspaceMetricStrip({ label, items, busy }: {
  label: string;
  items: WorkspaceMetric[];
  busy?: boolean;
}) {
  const descriptionId = useId();
  return (
    <div className="workspace-metric-strip" role="group" tabIndex={0} aria-label={label} aria-busy={busy}>
      {items.map(({ id, label, value, tone, selected, onSelect, description, note }) => {
        const content = <><span className="workspace-metric-label">{label}</span>
          <span className="workspace-metric-reading"><bdi className="workspace-metric-value">{value}</bdi>
            {note && <small>{note}</small>}
          </span></>;
        return onSelect ? (
          <button key={id} type="button" className="workspace-metric" data-tone={tone} aria-pressed={selected}
            title={description} aria-describedby={description ? `${descriptionId}-${id}` : undefined} onClick={onSelect}>
            {content}
            {description && <span id={`${descriptionId}-${id}`} hidden>{description}</span>}
          </button>
        ) : (
          <div key={id} className="workspace-metric" data-tone={tone} title={description}>
            {content}
            {description && <span className="sr-only">{description}</span>}
          </div>
        );
      })}
    </div>
  );
}

export function WorkspaceCommandBar({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <section aria-label={label} className={cn("workspace-command-bar", className)}>{children}</section>;
}

export function WorkspaceSearch({ label, placeholder, clearLabel, value, onChange }: {
  label: string;
  placeholder: string;
  clearLabel: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="workspace-search">
      <Search aria-hidden="true" className="workspace-search-icon" />
      <Input ref={input} type="search" value={value} onChange={event => onChange(event.target.value)}
        placeholder={placeholder} aria-label={label} />
      {value && <button type="button" className="workspace-search-clear" aria-label={clearLabel}
        onClick={() => { onChange(""); input.current?.focus(); }}><X size={16} /></button>}
    </div>
  );
}
