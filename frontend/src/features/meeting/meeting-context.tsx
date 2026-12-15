"use client";

import { createContext, useContext } from "react";

export interface MeetingContextValue {
  code: string;
  isHost: boolean;
  hostId: string;
  /** Account/guest id of this user (not the per-tab LiveKit identity). */
  selfId: string;
  /** Passcode from the invite link, if the user arrived with one. */
  passcode: string | null;
  /** Timestamp of the last mute this user did themselves (to spot host mutes). */
  markSelfMute: () => void;
}

export const MeetingContext = createContext<MeetingContextValue | null>(null);

export function useMeeting(): MeetingContextValue {
  const ctx = useContext(MeetingContext);
  if (!ctx) throw new Error("useMeeting must be used inside a meeting");
  return ctx;
}
