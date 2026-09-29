import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";
import { aditi } from "@/lib/mock";

function findProfile(username: string) {
  return username === aditi.username ? aditi : null;
}

export async function generateMetadata({ params }: PageProps<"/[username]">): Promise<Metadata> {
  const { username } = await params;
  return { title: findProfile(username)?.full_name ?? "Portfolio" };
}

export default async function PortfolioPage({ params }: PageProps<"/[username]">) {
  const { username } = await params;
  const profile = findProfile(username);
  if (!profile) notFound();

  return (
    <PlaceholderPage
      title={profile.full_name}
      summary={`${profile.full_name}'s public portfolio: name, bio and published projects, laid out like a magazine.`}
      milestone="M2"
      mockup="Portfolio.dc.html"
    />
  );
}
