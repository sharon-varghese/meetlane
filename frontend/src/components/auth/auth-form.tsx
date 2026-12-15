"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { useAuth } from "@/lib/auth/client";
import { errorMessage } from "@/services/api-service";

function safeNext(value: string | null): string {
  // Only allow same-site relative paths (no open redirects).
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const next = safeNext(params.get("next"));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") await login(email, password);
      else await register(name, email, password);
      router.replace(next);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  const isLogin = mode === "login";
  const query = params.get("next") ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
      <div>
        <h1 className="text-xl font-semibold text-white">
          {isLogin ? "Sign in" : "Create your account"}
        </h1>
        <p className="mt-1 text-sm text-ink-400">
          {isLogin ? "Host and manage your meetings." : "Free. Host meetings in seconds."}
        </p>
      </div>
      {!isLogin && (
        <div>
          <label className="label" htmlFor="name">
            Your name
          </label>
          <input
            id="name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
            autoComplete="name"
          />
        </div>
      )}
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          type="email"
          className="input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
      </div>
      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          type="password"
          className="input"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={isLogin ? 1 : 8}
          maxLength={128}
          required
          autoComplete={isLogin ? "current-password" : "new-password"}
        />
        {!isLogin && <p className="mt-1 text-xs text-ink-400">At least 8 characters.</p>}
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-danger-500/15 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary w-full" disabled={busy}>
        {busy && <Loader2 size={16} className="animate-spin" />}
        {isLogin ? "Sign in" : "Create account"}
      </button>
      <p className="text-center text-sm text-ink-400">
        {isLogin ? "New here? " : "Already have an account? "}
        <Link href={`${isLogin ? "/register" : "/login"}${query}`} className="text-brand-400 hover:underline">
          {isLogin ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </form>
  );
}
