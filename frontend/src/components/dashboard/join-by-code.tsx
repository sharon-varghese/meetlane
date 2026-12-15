"use client";

import { LogIn } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { parseMeetingCode } from "@/features/meeting/meeting-code";

export function JoinByCode({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const code = parseMeetingCode(value);
    if (!code) {
      setError("Enter a meeting code like abc-defg-hij, or paste an invite link.");
      return;
    }
    router.push(`/m/${code}`);
  }

  return (
    <form onSubmit={submit} className="w-full">
      <div className={`flex gap-2 ${compact ? "" : "flex-col sm:flex-row"}`}>
        <input
          aria-label="Meeting code or link"
          className="input flex-1"
          placeholder="Enter a code or link"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
        />
        <button type="submit" className="btn-secondary" disabled={!value.trim()}>
          <LogIn size={16} /> Join
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
    </form>
  );
}
