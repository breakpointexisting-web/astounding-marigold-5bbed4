import type { Metadata } from "next";
import { verifySignatureToken } from "@/lib/signature-token";
import { getReservationForSignatureToken } from "@/lib/repo";
import { buildMetadata } from "@/lib/seo";
import {
  SignaturePortalClient,
  InvalidSignature,
} from "@/components/site/signature-portal-client";

type Params = Promise<{ token: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  return buildMetadata({
    title: "Signature du contrat de location",
    description:
      "Signez électroniquement votre contrat de location de voiture.",
    noIndex: true,
  });
}

export default async function SignaturePage({ params }: { params: Params }) {
  const { token } = await params;
  const reference = verifySignatureToken(token);
  const reservation = reference
    ? await getReservationForSignatureToken(reference)
    : null;

  if (!reference || !reservation) {
    return <InvalidSignature />;
  }

  const data = {
    reference: reservation.reference,
    vehicle: reservation.vehicle
      ? {
          brand: reservation.vehicle.brand,
          model: reservation.vehicle.model,
          plate: (reservation.vehicle as any).plate ?? "",
        }
      : null,
    startDate: new Date(reservation.startDate).toISOString(),
    endDate: new Date(reservation.endDate).toISOString(),
    days: reservation.days,
    pickupLocation: reservation.pickupLocation,
    dropoffLocation: reservation.dropoffLocation,
    subtotalHT: reservation.subtotalHT,
    tvaAmount: reservation.tvaAmount,
    totalTTC: reservation.totalTTC,
    depositAmount: reservation.depositAmount,
    status: reservation.status,
    alreadySigned: Boolean((reservation as any).clientSignature),
    signedAt: (reservation as any).signedAt ?? null,
  };

  return <SignaturePortalClient token={token} data={data} />;
}
