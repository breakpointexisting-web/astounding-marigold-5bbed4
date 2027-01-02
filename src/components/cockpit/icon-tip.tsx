import type { ReactElement } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Infobulle des boutons réduits à une icône : au survol et au focus clavier.
 * Le bouton garde son `aria-label` ; l'infobulle ne fait que le montrer. */
export function IconTip({ label, children }: { label: string; children: ReactElement }) {
  return <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent sideOffset={6} collisionPadding={8} className="icon-tip">{label}</TooltipContent>
  </Tooltip>;
}
