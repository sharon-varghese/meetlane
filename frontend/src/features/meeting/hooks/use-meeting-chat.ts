"use client";

import { useDataChannel, useRoomContext } from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";

import { apiRequest } from "@/services/api-service";
import type { ChatMessage } from "@/types/meeting";

const CHAT_TOPIC = "chat";
const decoder = new TextDecoder();

/**
 * Chat is stored by the API (POST) and fanned out by the API to the room on the
 * "chat" data topic. History is (re)loaded on mount and after reconnects.
 */
export function useMeetingChat(code: string, selfId: string, panelOpen: boolean) {
  const room = useRoomContext();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [unread, setUnread] = useState(0);
  const openRef = useRef(panelOpen);

  const merge = useCallback((incoming: ChatMessage[]) => {
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const fresh = incoming.filter((m) => !seen.has(m.id));
      if (fresh.length === 0) return prev;
      return [...prev, ...fresh].sort((a, b) => a.created_at.localeCompare(b.created_at));
    });
  }, []);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      try {
        const history = await apiRequest<ChatMessage[]>(`meetings/${code}/messages`);
        if (active) merge(history);
      } catch {
        // history is best effort; live messages still arrive
      }
    }
    void loadHistory();
    room.on(RoomEvent.Reconnected, loadHistory);
    return () => {
      active = false;
      room.off(RoomEvent.Reconnected, loadHistory);
    };
  }, [code, merge, room]);

  // Opening the panel marks everything read (state adjusted during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(panelOpen);
  if (panelOpen !== wasOpen) {
    setWasOpen(panelOpen);
    if (panelOpen) setUnread(0);
  }
  useEffect(() => {
    openRef.current = panelOpen;
  }, [panelOpen]);

  useDataChannel(CHAT_TOPIC, (msg) => {
    try {
      const message = JSON.parse(decoder.decode(msg.payload)) as ChatMessage;
      if (!message?.id) return;
      merge([message]);
      if (!openRef.current && message.sender_identity !== selfId) setUnread((n) => n + 1);
    } catch {
      // ignore malformed packets
    }
  });

  const send = useCallback(
    async (text: string) => {
      const message = await apiRequest<ChatMessage>(`meetings/${code}/messages`, { text }, "POST");
      merge([message]);
    },
    [code, merge],
  );

  return { messages, unread, send };
}
