"use client";

import { Loader2, SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useToast } from "@/components/ui/toaster";
import { errorMessage } from "@/services/api-service";
import type { ChatMessage } from "@/types/meeting";

import { useMeeting } from "../meeting-context";

const MAX_LENGTH = 2000;

export function ChatPanel({
  messages,
  onSend,
}: {
  messages: ChatMessage[];
  onSend: (text: string) => Promise<void>;
}) {
  const { selfId } = useMeeting();
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    try {
      await onSend(value);
      setText("");
      stickToBottom.current = true;
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="flex-1 space-y-3 overflow-y-auto px-4 py-3"
        aria-live="polite"
      >
        {messages.length === 0 && (
          <p className="pt-8 text-center text-sm text-ink-400">
            Messages are visible to everyone in the meeting.
          </p>
        )}
        {messages.map((m, i) => {
          const mine = m.sender_identity === selfId;
          const grouped = i > 0 && messages[i - 1].sender_identity === m.sender_identity;
          return (
            <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
              {!grouped && (
                <p className="mb-0.5 text-xs text-ink-400">
                  <span className="font-semibold text-ink-200">{mine ? "You" : m.sender_name}</span>{" "}
                  {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </p>
              )}
              <p
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm break-words whitespace-pre-wrap ${
                  mine ? "bg-brand-500 text-white" : "bg-ink-700 text-ink-200"
                }`}
              >
                {m.text}
              </p>
            </div>
          );
        })}
      </div>
      <form onSubmit={submit} className="flex items-end gap-2 border-t border-ink-700 p-3">
        <textarea
          aria-label="Message"
          className="input max-h-32 min-h-10 resize-none"
          rows={1}
          placeholder="Message everyone"
          value={text}
          maxLength={MAX_LENGTH}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <button type="submit" aria-label="Send" className="btn-primary px-3" disabled={!text.trim() || sending}>
          {sending ? <Loader2 size={16} className="animate-spin" /> : <SendHorizontal size={16} />}
        </button>
      </form>
    </>
  );
}
