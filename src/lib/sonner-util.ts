// Helper pour sonner toast (compatible avec le composant Toaster de shadcn)
"use client";
import { toast } from "sonner";

export function sonnerToast(message: string, options?: any) {
  return toast(message, options);
}

export { toast };
