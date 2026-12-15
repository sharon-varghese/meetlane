"use client";

import { LogOut, Video } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useAuth } from "@/lib/auth/client";

export function Navbar() {
  const { identity, isUser, logout, loading } = useAuth();
  const router = useRouter();

  return (
    <header className="border-b border-ink-800 bg-ink-950/80 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href={isUser ? "/dashboard" : "/"} className="flex items-center gap-2 font-semibold text-white">
          <span className="grid size-8 place-items-center rounded-lg bg-brand-500">
            <Video size={18} />
          </span>
          Meetlane
        </Link>
        {!loading && (
          <div className="flex items-center gap-2">
            {isUser && identity ? (
              <>
                <span className="hidden text-sm text-ink-400 sm:inline">{identity.display_name}</span>
                <button
                  className="btn-ghost"
                  onClick={async () => {
                    await logout();
                    router.push("/");
                  }}
                >
                  <LogOut size={16} /> Sign out
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="btn-ghost">
                  Sign in
                </Link>
                <Link href="/register" className="btn-primary">
                  Sign up free
                </Link>
              </>
            )}
          </div>
        )}
      </nav>
    </header>
  );
}
