import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthForm } from "@/components/auth/auth-form";
import { Navbar } from "@/components/ui/navbar";

export const metadata: Metadata = { title: "Sign up" };

export default function Page() {
  return (
    <>
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <Suspense>
          <AuthForm mode="register" />
        </Suspense>
      </main>
    </>
  );
}
