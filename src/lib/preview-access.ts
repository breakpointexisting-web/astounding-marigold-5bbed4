export interface PreviewEnvironment {
  VERCEL_ENV?: string;
  NODE_ENV?: string;
}

/**
 * Les aperçus sans session peuvent ouvrir la démo fictive, mais jamais la
 * production. Les API et les pages publiques sont gérées séparément.
 */
export function shouldOpenDemoPreview(env: PreviewEnvironment = process.env): boolean {
  return env.VERCEL_ENV === "preview" ||
    env.VERCEL_ENV === "development" ||
    (!env.VERCEL_ENV && env.NODE_ENV === "development");
}
