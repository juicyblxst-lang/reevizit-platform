import { notFound } from "next/navigation";

// Service pages are only resolvable from the published catalogue.
// Stage 4 will define the catalogue contract; until then no slug is public.
export default async function ServicePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await params;
  notFound();
}
