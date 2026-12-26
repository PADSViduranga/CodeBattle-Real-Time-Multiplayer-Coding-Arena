"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/Button";

const VISITS_KEY = "cb:pages-visited";
const LAST_KEY = "cb:last-page";

// Counts the pages opened inside the app in this tab, so Back knows
// whether the previous page is one of ours
export function useTrackPageVisits() {
  const pathname = usePathname();
  useEffect(() => {
    try {
      // Count each page once, even if this runs twice for the same page
      if (sessionStorage.getItem(LAST_KEY) === pathname) return;
      sessionStorage.setItem(LAST_KEY, pathname);
      const visits = Number(sessionStorage.getItem(VISITS_KEY) ?? "0");
      sessionStorage.setItem(VISITS_KEY, String(visits + 1));
    } catch {
      // Storage can be blocked; Back then always goes to the fallback page
    }
  }, [pathname]);
}

// Goes to the previous page, or to `fallback` when the visitor came from outside the app
export function BackButton({ fallback = "/home" }: { fallback?: string }) {
  const router = useRouter();

  const goBack = () => {
    let visits = 0;
    try {
      visits = Number(sessionStorage.getItem(VISITS_KEY) ?? "0");
    } catch {
      visits = 0;
    }
    if (visits > 1 && window.history.length > 1) router.back();
    else router.push(fallback);
  };

  return (
    <Button variant="white" size="sm" onClick={goBack} aria-label="Go back to the previous page">
      ← Back
    </Button>
  );
}
