import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { Suspense } from "react";

import { MeetingPage } from "./meeting-page";

export const metadata: Metadata = { title: "Meeting" };

export default function Page({ params }: PageProps<"/m/[code]">) {
  return (
    <main className="flex h-dvh flex-col">
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center text-ink-400">
            <Loader2 className="animate-spin" />
          </div>
        }
      >
        <MeetingPage params={params} />
      </Suspense>
    </main>
  );
}
