"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/ui/Logo";
import { SoundToggle } from "@/components/ui/SoundToggle";
import { ICON_BUTTON, LogoutIcon, SettingsIcon } from "@/components/ui/NavIcons";
import { BackButton, useTrackPageVisits } from "@/components/ui/BackButton";
import { endGuest } from "@/lib/guest";
import type { User } from "@/lib/types";

interface AppNavProps {
  active: "home" | "play" | "practice" | "daily" | "leaderboard" | "history" | "profile" | "settings" | "admin" | "none";
  user: User | null;
  onLogout?: () => void;
}

export function AppNav({ active, user, onLogout }: AppNavProps) {
  useTrackPageVisits();
  const router = useRouter();

  // Ends any guest session, logs out and returns to the landing page
  const logout = () => {
    endGuest();
    onLogout?.();
    router.push("/");
  };

  const links = [
    { key: "home", href: "/home", label: "Home" },
    { key: "play", href: "/play", label: "Play" },
    { key: "practice", href: "/practice", label: "Practice" },
    { key: "daily", href: "/daily", label: "Daily" },
    { key: "leaderboard", href: "/leaderboard", label: "Leaderboard" },
    ...(user ? [{ key: "history", href: "/history", label: "History" }, { key: "profile", href: "/profile", label: "Profile" }] : []),
    ...(user?.role === "admin" ? [{ key: "admin", href: "/admin", label: "Admin" }] : []),
  ];

  return (
    <>
      <header className="border-b-[3px] border-ink bg-white">
        <nav aria-label="Main" className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-8 py-3.5">
          <Logo />
          <div className="order-3 flex w-full flex-wrap gap-2 text-base font-extrabold">
            {links.map((l) => (
              <Link
                key={l.key}
                href={l.href}
                aria-current={active === l.key ? "page" : undefined}
                className={`rounded-xl px-4 py-2.5 ${active === l.key ? "bg-ink text-white" : "hover:bg-green-tint"}`}
              >
                {l.label}
              </Link>
            ))}
          </div>
          <div className="order-2 flex items-center gap-3">
            <SoundToggle />
            {user ? (
              <>
                <Link href="/profile" aria-label="Your profile" className="cb-press flex items-center gap-2.5 rounded-full border-[3px] border-ink bg-white py-1 pl-1 pr-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-green font-display text-lg font-bold uppercase">
                    {user.username[0]}
                  </span>
                  <span className="text-[15px] font-extrabold">{user.username}</span>
                  <span className="rounded-full border-2 border-ink bg-sun px-2.5 py-0.5 text-sm font-extrabold">{user.rating}</span>
                </Link>
                <Link href="/settings" aria-label="Settings" title="Settings" className={`${ICON_BUTTON} bg-white`}>
                  <SettingsIcon />
                </Link>
                {onLogout && (
                  <button type="button" onClick={logout} aria-label="Log out" title="Log out" className={`${ICON_BUTTON} bg-rival-tint`}>
                    <LogoutIcon />
                  </button>
                )}
              </>
            ) : (
              <>
                <span className="rounded-full border-[3px] border-ink bg-white px-4 py-1.5 text-[15px] font-extrabold">Guest</span>
                <button type="button" onClick={logout} aria-label="Leave guest mode" title="Leave guest mode" className={`${ICON_BUTTON} bg-rival-tint`}>
                  <LogoutIcon />
                </button>
              </>
            )}
          </div>
        </nav>
      </header>
      {/* Every page except Home shows a Back button */}
      {active !== "home" && (
        <div className="mx-auto max-w-[1200px] px-8 pt-5">
          <BackButton />
        </div>
      )}
    </>
  );
}
