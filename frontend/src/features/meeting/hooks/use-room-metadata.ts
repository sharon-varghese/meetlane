"use client";

import { useRoomInfo } from "@livekit/components-react";
import { useMemo } from "react";

import type { RoomInfo, RoomMetadata } from "@/types/meeting";

/** Live meeting settings, pushed by the API through LiveKit room metadata. */
export function useRoomMetadata(fallback: RoomInfo): RoomMetadata {
  const { metadata } = useRoomInfo();
  return useMemo(() => {
    const base: RoomMetadata = {
      code: fallback.code,
      title: fallback.title,
      host_id: fallback.host_id,
      locked: false,
      waiting_room: false,
      started_at: null,
    };
    if (!metadata) return base;
    try {
      return { ...base, ...(JSON.parse(metadata) as Partial<RoomMetadata>) };
    } catch {
      return base;
    }
  }, [fallback.code, fallback.host_id, fallback.title, metadata]);
}
