"use client";

import Link from "next/link";

import { useAuth } from "@/lib/auth/client";

export function EndedScreen({
  message,
  canRejoin,
  onRejoin,
}: {
  message: string;
  canRejoin: boolean;
  onRejoin: () => void;
}) {
  const { isUser } = useAuth();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-5 text-center">
      <h1 className="max-w-md text-2xl font-semibold text-white">{message}</h1>
      <div className="flex gap-3">
        {canRejoin && (
          <button className="btn-primary" onClick={onRejoin}>
            Rejoin
          </button>
        )}
        <Link href={isUser ? "/dashboard" : "/"} className="btn-secondary">
          {isUser ? "Back to meetings" : "Home"}
        </Link>
      </div>
    </div>
  );
}
