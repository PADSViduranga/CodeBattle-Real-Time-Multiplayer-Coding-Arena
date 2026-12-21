import { Suspense } from "react";
import { PublicProfile } from "@/components/PublicProfile";

// The username comes from the URL, so the profile renders in the browser.
// Suspense lets the rest of the page be prerendered around it.
export default function PublicProfilePage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-ground" />}>
      <PublicProfile />
    </Suspense>
  );
}
