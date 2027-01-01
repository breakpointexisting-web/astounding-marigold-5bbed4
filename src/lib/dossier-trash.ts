export type TrashModule = "invoices" | "infractions" | "sinistres";
export const TRASH_PAGE_SIZE = 25;

export interface TrashedDossier {
  id: string;
  reference: string;
  deletedAt: string;
}
