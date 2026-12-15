"use client";

import { CalendarPlus, Copy, Loader2, Lock, Play, Trash2, Users, Video } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toaster";
import { inviteLink } from "@/features/meeting/meeting-code";
import { useAuth } from "@/lib/auth/client";
import { apiRequest, errorMessage } from "@/services/api-service";
import type { Meeting } from "@/types/meeting";

import { JoinByCode } from "./join-by-code";

export function Dashboard() {
  const { identity, isUser, loading } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [meetings, setMeetings] = useState<Meeting[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);

  useEffect(() => {
    if (loading) return;
    // A guest session (from joining a meeting) can't host: send them to sign in.
    if (!isUser) {
      router.replace("/login?next=/dashboard");
      return;
    }
    let active = true;
    async function load() {
      try {
        const list = await apiRequest<Meeting[]>("meetings");
        if (active) setMeetings(list);
      } catch (err) {
        if (!active) return;
        toast(errorMessage(err), "error");
        setMeetings([]);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [isUser, loading, router, toast]);

  async function create(body: { title?: string; passcode?: string; waiting_room?: boolean }) {
    setCreating(true);
    try {
      const meeting = await apiRequest<Meeting>("meetings", body, "POST");
      router.push(`/m/${meeting.code}`);
    } catch (err) {
      toast(errorMessage(err), "error");
      setCreating(false);
    }
  }

  async function remove(code: string) {
    if (!confirm("Delete this meeting? Anyone in it will be disconnected.")) return;
    try {
      await apiRequest(`meetings/${code}`, undefined, "DELETE");
      setMeetings((all) => all?.filter((m) => m.code !== code) ?? null);
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  async function copy(meeting: Meeting) {
    await navigator.clipboard.writeText(inviteLink(meeting.code, meeting.passcode));
    toast("Invite link copied", "success");
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-white">
          {identity ? `Hi, ${identity.display_name.split(" ")[0]}` : "Meetings"}
        </h1>
        <p className="text-sm text-ink-400">Start, schedule or join a meeting.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <button
          className="card group flex flex-col items-start gap-3 p-5 text-left transition-colors hover:border-brand-500"
          onClick={() => create({})}
          disabled={creating}
        >
          <span className="grid size-11 place-items-center rounded-xl bg-brand-500 text-white">
            {creating ? <Loader2 className="animate-spin" size={20} /> : <Video size={20} />}
          </span>
          <span>
            <span className="block font-semibold text-white">New meeting</span>
            <span className="text-sm text-ink-400">Start an instant meeting</span>
          </span>
        </button>
        <button
          className="card flex flex-col items-start gap-3 p-5 text-left transition-colors hover:border-brand-500"
          onClick={() => setShowSchedule(true)}
        >
          <span className="grid size-11 place-items-center rounded-xl bg-ink-700 text-white">
            <CalendarPlus size={20} />
          </span>
          <span>
            <span className="block font-semibold text-white">Create with options</span>
            <span className="text-sm text-ink-400">Title, passcode, waiting room</span>
          </span>
        </button>
        <div className="card flex flex-col justify-center gap-3 p-5">
          <span className="font-semibold text-white">Join a meeting</span>
          <JoinByCode compact />
        </div>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-400">
          Your meetings
        </h2>
        {meetings === null ? (
          <div className="flex justify-center py-10 text-ink-400">
            <Loader2 className="animate-spin" />
          </div>
        ) : meetings.length === 0 ? (
          <p className="card p-6 text-sm text-ink-400">No meetings yet. Start one above.</p>
        ) : (
          <ul className="card divide-y divide-ink-700">
            {meetings.map((m) => (
              <li key={m.code} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-white">{m.title}</p>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-400">
                    <span className="font-mono">{m.code}</span>
                    {m.passcode && (
                      <span className="flex items-center gap-1">
                        <Lock size={12} /> Passcode
                      </span>
                    )}
                    {m.waiting_room && (
                      <span className="flex items-center gap-1">
                        <Users size={12} /> Waiting room
                      </span>
                    )}
                    <span>
                      {m.ended_at
                        ? "Ended"
                        : m.started_at
                          ? `Started ${new Date(m.started_at).toLocaleString()}`
                          : `Created ${new Date(m.created_at).toLocaleDateString()}`}
                    </span>
                  </p>
                </div>
                {!m.ended_at && (
                  <>
                    <button className="btn-ghost" onClick={() => copy(m)} title="Copy invite link">
                      <Copy size={16} /> <span className="hidden sm:inline">Copy link</span>
                    </button>
                    <button className="btn-primary" onClick={() => router.push(`/m/${m.code}`)}>
                      <Play size={16} /> Start
                    </button>
                  </>
                )}
                <button
                  className="btn-ghost text-red-300"
                  onClick={() => remove(m.code)}
                  aria-label={`Delete ${m.title}`}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ScheduleModal
        open={showSchedule}
        busy={creating}
        onClose={() => setShowSchedule(false)}
        onCreate={create}
      />
    </div>
  );
}

function ScheduleModal({
  open,
  busy,
  onClose,
  onCreate,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onCreate: (body: { title?: string; passcode?: string; waiting_room?: boolean }) => void;
}) {
  const [title, setTitle] = useState("");
  const [passcode, setPasscode] = useState("");
  const [waitingRoom, setWaitingRoom] = useState(true);
  const passcodeValid = passcode === "" || /^[A-Za-z0-9]{4,32}$/.test(passcode);

  return (
    <Modal
      open={open}
      title="New meeting"
      onClose={onClose}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={busy || !passcodeValid}
            onClick={() =>
              onCreate({ title, passcode: passcode || undefined, waiting_room: waitingRoom })
            }
          >
            {busy && <Loader2 size={16} className="animate-spin" />} Create & start
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label" htmlFor="m-title">
            Title
          </label>
          <input
            id="m-title"
            className="input"
            value={title}
            maxLength={200}
            placeholder="Weekly sync"
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="m-pass">
            Passcode (optional)
          </label>
          <input
            id="m-pass"
            className="input font-mono"
            value={passcode}
            maxLength={32}
            placeholder="4–32 letters or digits"
            onChange={(e) => setPasscode(e.target.value.trim())}
          />
          {!passcodeValid && (
            <p className="mt-1 text-xs text-red-300">Use 4–32 letters or digits.</p>
          )}
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-brand-500"
            checked={waitingRoom}
            onChange={(e) => setWaitingRoom(e.target.checked)}
          />
          Waiting room: you admit people before they join
        </label>
      </div>
    </Modal>
  );
}
