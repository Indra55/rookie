import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { loadBundle } from "@/lib/load";
import Watch from "../Watch";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const b = await loadBundle((await params).id);
  return { title: b ? `Rookie · ${b.match.home.name} v ${b.match.away.name}` : "Rookie" };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (id === "featured") redirect("/watch");
  const bundle = await loadBundle(id);
  if (!bundle) notFound();
  return <Watch bundle={bundle} />;
}
