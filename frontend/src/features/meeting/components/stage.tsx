"use client";

import { type TrackReferenceOrPlaceholder, isTrackReference, useTracks } from "@livekit/components-react";
import { RoomEvent, Track } from "livekit-client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";

import { ParticipantTile } from "./participant-tile";

const PAGE_SIZE = 25;

function gridShape(count: number): { cols: number; rows: number } {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  const cols = Math.ceil(Math.sqrt(count));
  return { cols, rows: Math.ceil(count / cols) };
}

function trackKey(t: TrackReferenceOrPlaceholder): string {
  return `${t.participant.identity}:${t.source}`;
}

/** Gallery view, or speaker-style view with the shared screen when someone shares. */
export function Stage() {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    {
      onlySubscribed: false,
      updateOnlyOn: [
        RoomEvent.ParticipantConnected,
        RoomEvent.ParticipantDisconnected,
        RoomEvent.TrackPublished,
        RoomEvent.TrackUnpublished,
        RoomEvent.LocalTrackPublished,
        RoomEvent.LocalTrackUnpublished,
        RoomEvent.TrackSubscribed,
        RoomEvent.TrackUnsubscribed,
      ],
    },
  );

  const screens = useMemo(
    () => tracks.filter((t) => t.source === Track.Source.ScreenShare && isTrackReference(t)),
    [tracks],
  );
  const cameras = useMemo(() => {
    const cams = tracks.filter((t) => t.source === Track.Source.Camera);
    // You first, then in join order (stable positions, like a gallery).
    return cams.sort((a, b) => {
      if (a.participant.isLocal !== b.participant.isLocal) return a.participant.isLocal ? -1 : 1;
      return (a.participant.joinedAt?.getTime() ?? 0) - (b.participant.joinedAt?.getTime() ?? 0);
    });
  }, [tracks]);

  if (screens.length > 0) return <FocusLayout screens={screens} cameras={cameras} />;
  return <GridLayout tiles={cameras} />;
}

function GridLayout({ tiles }: { tiles: TrackReferenceOrPlaceholder[] }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(tiles.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);

  const visible = tiles.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const { cols, rows } = gridShape(visible.length);

  return (
    <div className="relative flex min-h-0 flex-1 p-2 sm:p-3">
      <div
        className="grid min-h-0 w-full gap-2"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
        }}
      >
        {visible.map((t) => (
          <ParticipantTile key={trackKey(t)} trackRef={t} compact={visible.length > 9} />
        ))}
      </div>
      {pages > 1 && (
        <>
          <PageButton side="left" disabled={current === 0} onClick={() => setPage(current - 1)} />
          <PageButton side="right" disabled={current === pages - 1} onClick={() => setPage(current + 1)} />
          <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs">
            {current + 1} / {pages}
          </span>
        </>
      )}
    </div>
  );
}

function PageButton({ side, disabled, onClick }: { side: "left" | "right"; disabled: boolean; onClick: () => void }) {
  return (
    <button
      aria-label={side === "left" ? "Previous page" : "Next page"}
      disabled={disabled}
      onClick={onClick}
      className={`absolute top-1/2 ${side === "left" ? "left-3" : "right-3"} grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80 disabled:hidden`}
    >
      {side === "left" ? <ChevronLeft /> : <ChevronRight />}
    </button>
  );
}

function FocusLayout({
  screens,
  cameras,
}: {
  screens: TrackReferenceOrPlaceholder[];
  cameras: TrackReferenceOrPlaceholder[];
}) {
  // Show the most recent share by default; let people switch if several are sharing.
  const [selected, setSelected] = useState<string | null>(null);
  const main = screens.find((s) => trackKey(s) === selected) ?? screens[screens.length - 1];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2 sm:p-3 lg:flex-row">
      <div className="relative min-h-0 flex-1">
        <ParticipantTile trackRef={main} contain />
        {screens.length > 1 && (
          <div className="absolute top-2 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-black/60 p-1">
            {screens.map((s) => (
              <button
                key={trackKey(s)}
                onClick={() => setSelected(trackKey(s))}
                className={`rounded-full px-3 py-1 text-xs ${
                  s === main ? "bg-white text-ink-950" : "text-white hover:bg-white/10"
                }`}
              >
                {s.participant.name || "Guest"}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex shrink-0 gap-2 overflow-x-auto lg:w-60 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto">
        {cameras.map((t) => (
          <div key={trackKey(t)} className="aspect-video w-44 shrink-0 lg:w-full">
            <ParticipantTile trackRef={t} compact />
          </div>
        ))}
      </div>
    </div>
  );
}
