import { PlaceDetailClient } from "@/components/places/PlaceDetailClient";

export default async function PlaceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PlaceDetailClient placeId={id} />;
}
