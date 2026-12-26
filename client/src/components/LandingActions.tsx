"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { getToken } from "@/lib/auth";
import { isGuest, startGuest } from "@/lib/guest";

// Sends logged-in users and active guests from the landing page to the home page
export function SendHome() {
  const router = useRouter();
  useEffect(() => {
    if (getToken() || isGuest()) router.replace("/home");
  }, [router]);
  return null;
}

// Starts a guest session and opens the home page
export function GuestButton({ children, size = "lg" }: { children: ReactNode; size?: "sm" | "md" | "lg" }) {
  const router = useRouter();
  const play = () => {
    startGuest();
    router.push("/home");
  };
  return <Button variant="white" size={size} onClick={play}>{children}</Button>;
}
