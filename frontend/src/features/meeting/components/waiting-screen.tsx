"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef } from "react";

import { ApiError, apiRequest } from "@/services/api-service";
import type { JoinResponse } from "@/types/meeting";

const POLL_MS = 3000;

interface WaitingScreenProps {
  code: string;
  ticket: string;
  title: string;
  onAdmitted: (join: JoinResponse) => void;
  onEnded: (message: string, canRejoin: boolean) => void;
  onCancel: () => void;
}

/** Polls the API until the host admits or denies this guest. */
export function WaitingScreen({ code, ticket, title, onAdmitted, onEnded, onCancel }: WaitingScreenProps) {
  const handlers = useRef({ onAdmitted, onEnded });
  useEffect(() => {
    handlers.current = { onAdmitted, onEnded };
  });

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;

    async function poll() {
      try {
        const res = await apiRequest<JoinResponse>(`meetings/${code}/lobby/${ticket}`);
        failures = 0;
        if (stopped) return;
        if (res.status === "admitted") return handlers.current.onAdmitted(res);
        if (res.status === "denied")
          return handlers.current.onEnded("The host didn't let you into this meeting.", false);
      } catch (err) {
        if (stopped) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 410)) {
          return handlers.current.onEnded(err.message, err.status === 404);
        }
        if (++failures >= 10) {
          return handlers.current.onEnded("Lost connection while waiting to join.", true);
        }
      }
      timer = setTimeout(poll, POLL_MS);
    }
    timer = setTimeout(poll, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [code, ticket]);

  async function cancel() {
    await apiRequest(`meetings/${code}/lobby/${ticket}`, undefined, "DELETE").catch(() => undefined);
    onCancel();
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-5 text-center">
      <Loader2 className="animate-spin text-brand-400" size={36} />
      <div>
        <h1 className="text-xl font-semibold text-white">Waiting for the host to let you in</h1>
        <p className="mt-1 text-sm text-ink-400">{title}</p>
      </div>
      <button className="btn-secondary" onClick={cancel}>
        Leave waiting room
      </button>
    </div>
  );
}
