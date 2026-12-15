"use client";

import { useMediaDeviceSelect } from "@livekit/components-react";
import { Check, ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const LABELS: Record<MediaDeviceKind, string> = {
  audioinput: "Microphone",
  audiooutput: "Speaker",
  videoinput: "Camera",
};

/** Small popover next to a control for switching devices mid-meeting. */
export function DeviceMenu({ kinds }: { kinds: MediaDeviceKind[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        aria-label={`Choose ${kinds.map((k) => LABELS[k].toLowerCase()).join(" / ")}`}
        onClick={() => setOpen((v) => !v)}
        className="grid h-10 w-5 place-items-center rounded text-ink-400 hover:bg-ink-700 hover:text-white"
      >
        <ChevronUp size={14} />
      </button>
      {open && (
        <div className="absolute bottom-full left-0 z-30 mb-2 w-72 rounded-xl border border-ink-700 bg-ink-800 py-2 shadow-xl">
          {kinds.map((kind) => (
            <DeviceList key={kind} kind={kind} />
          ))}
        </div>
      )}
    </div>
  );
}

function DeviceList({ kind }: { kind: MediaDeviceKind }) {
  const { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({ kind });
  // Safari and Firefox can't route audio to a chosen output device.
  if (kind === "audiooutput" && devices.length === 0) return null;
  return (
    <div className="px-2 py-1">
      <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
        {LABELS[kind]}
      </p>
      {devices.length === 0 && <p className="px-2 py-1 text-sm text-ink-400">No devices found</p>}
      {devices.map((d, i) => {
        const active = d.deviceId === activeDeviceId || (!activeDeviceId && d.deviceId === "default");
        return (
          <button
            key={d.deviceId || i}
            onClick={() => void setActiveMediaDevice(d.deviceId)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-ink-700"
          >
            <span className="w-4">{active && <Check size={14} className="text-brand-400" />}</span>
            <span className="truncate">{d.label || `${LABELS[kind]} ${i + 1}`}</span>
          </button>
        );
      })}
    </div>
  );
}
