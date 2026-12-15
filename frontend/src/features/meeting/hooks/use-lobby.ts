"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useToast } from "@/components/ui/toaster";
import { apiRequest, errorMessage } from "@/services/api-service";
import type { WaitingGuest } from "@/types/meeting";

const POLL_MS = 3000;

/** Host-side view of the waiting room, refreshed by polling the API. */
export function useLobby(code: string, enabled: boolean) {
  const { toast } = useToast();
  const [waiting, setWaiting] = useState<WaitingGuest[]>([]);
  const known = useRef<Set<string>>(new Set());

  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    async function poll() {
      try {
        const list = await apiRequest<WaitingGuest[]>(`meetings/${code}/lobby`);
        if (!active) return;
        const newcomers = list.filter((g) => !known.current.has(g.ticket));
        known.current = new Set(list.map((g) => g.ticket));
        if (newcomers.length === 1) toast(`${newcomers[0].name} is waiting to join`);
        else if (newcomers.length > 1) toast(`${newcomers.length} people are waiting to join`);
        setWaiting(list);
      } catch {
        // transient; next poll retries
      }
    }
    void poll();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void poll();
    }, POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [code, enabled, toast, version]);

  const act = useCallback(
    async (path: string) => {
      try {
        await apiRequest(`meetings/${code}/lobby/${path}`, {}, "POST");
      } catch (err) {
        toast(errorMessage(err), "error");
      }
      refresh();
    },
    [code, refresh, toast],
  );

  return {
    waiting,
    admit: (ticket: string) => act(`${ticket}/admit`),
    deny: (ticket: string) => act(`${ticket}/deny`),
    admitAll: () => act("admit-all"),
  };
}
