import type { Metadata } from "next";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://ahmed-red-cars.ma";
const SITE_NAME = "AHMED-RED-CARS";

export function buildMetadata({
  title,
  description,
  path = "",
  image,
  noIndex = false,
}: {
  title: string;
  description: string;
  path?: string;
  image?: string;
  noIndex?: boolean;
}): Metadata {
  const url = `${SITE_URL}${path}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      locale: "fr_MA",
      type: "website",
      images: [{ url: image || "/images/morocco-road.webp" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image || "/images/morocco-road.webp"],
    },
    ...(noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}
