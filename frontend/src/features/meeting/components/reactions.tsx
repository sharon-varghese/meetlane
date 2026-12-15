"use client";

import { useDataChannel, useLocalParticipant } from "@livekit/components-react";
import { useCallback, useRef, useState } from "react";

export const REACTIONS = ["👍", "👏", "❤️", "😂", "😮", "🎉"] as const;

const TOPIC = "reaction";
const LIFETIME_MS = 3200;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface Reaction {
  id: number;
  emoji: string;
  name: string;
  left: number;
}

/** Ephemeral emoji reactions, sent peer-to-peer over the LiveKit data channel. */
export function useReactions() {
  const { localParticipant } = useLocalParticipant();
  const [items, setItems] = useState<Reaction[]>([]);
  const nextId = useRef(1);

  const show = useCallback((emoji: string, name: string) => {
    const id = nextId.current++;
    setItems((all) => [...all.slice(-30), { id, emoji, name, left: 8 + Math.random() * 20 }]);
    setTimeout(() => setItems((all) => all.filter((r) => r.id !== id)), LIFETIME_MS);
  }, []);

  const { send: sendData } = useDataChannel(TOPIC, (msg) => {
    try {
      const { emoji } = JSON.parse(decoder.decode(msg.payload)) as { emoji?: string };
      if (emoji && (REACTIONS as readonly string[]).includes(emoji)) {
        show(emoji, msg.from?.name || "Guest");
      }
    } catch {
      // ignore malformed packets
    }
  });

  const send = useCallback(
    (emoji: string) => {
      show(emoji, localParticipant.name || "You");
      void sendData(encoder.encode(JSON.stringify({ emoji })), { reliable: false, topic: TOPIC });
    },
    [localParticipant.name, sendData, show],
  );

  return { items, send };
}

export function ReactionsOverlay({ reactions }: { reactions: Reaction[] }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-64 overflow-hidden">
      {reactions.map((r) => (
        <div
          key={r.id}
          className="absolute bottom-2 flex animate-float-up flex-col items-center"
          style={{ left: `${r.left}%` }}
        >
          <span className="text-4xl drop-shadow">{r.emoji}</span>
          <span className="mt-0.5 max-w-28 truncate rounded bg-black/60 px-1.5 text-[10px] text-white">
            {r.name}
          </span>
        </div>
      ))}
    </div>
  );
}
