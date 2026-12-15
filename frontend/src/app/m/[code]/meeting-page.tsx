"use client";

import { use } from "react";

import { MeetingFlow } from "@/features/meeting/meeting-flow";

export function MeetingPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  return <MeetingFlow code={decodeURIComponent(code).toLowerCase()} />;
}
