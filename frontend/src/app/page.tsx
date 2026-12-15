import { MonitorUp, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";

import { JoinByCode } from "@/components/dashboard/join-by-code";
import { Navbar } from "@/components/ui/navbar";

const FEATURES = [
  { icon: Users, title: "Meetings of any size", text: "Media is routed by an SFU, so quality holds up as people join." },
  { icon: MonitorUp, title: "Screen sharing & chat", text: "Share your screen, chat, raise your hand and react." },
  { icon: ShieldCheck, title: "Host controls", text: "Passcodes, waiting room, lock, mute and remove participants." },
];

export default function LandingPage() {
  return (
    <>
      <Navbar />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-16 px-5 py-16">
        <section className="max-w-2xl space-y-6">
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Video meetings that just work.
          </h1>
          <p className="text-lg text-ink-400">
            Start a meeting in one click and share the link. Guests join from the browser, with no
            download and no account.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <Link href="/dashboard" className="btn-primary px-6">
              Start a meeting
            </Link>
            <div className="sm:w-96">
              <JoinByCode compact />
            </div>
          </div>
        </section>
        <section className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card p-5">
              <Icon className="text-brand-400" size={22} />
              <h2 className="mt-3 font-semibold text-white">{title}</h2>
              <p className="mt-1 text-sm text-ink-400">{text}</p>
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
