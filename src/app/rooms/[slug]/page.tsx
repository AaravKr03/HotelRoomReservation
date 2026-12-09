import { notFound } from "next/navigation";
import { HOTEL_ROOMS } from "@/data/hotels";
import { RoomPreviewClient } from "@/components/RoomPreviewClient";

export function generateStaticParams() {
  return HOTEL_ROOMS.map((r) => ({ slug: r.slug }));
}

export default async function RoomPreviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const room = HOTEL_ROOMS.find((r) => r.slug === slug);
  if (!room) notFound();

  return <RoomPreviewClient room={room} />;
}
