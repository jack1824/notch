import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <PlaceholderPage
      title="Welcome to your Studio"
      summary="Log in with a link sent to your email, or with Google. New students then pick a username for their portfolio address."
      milestone="M4"
    />
  );
}
