import { useEffect, useRef, useState } from "react";
import { parseTimeToToday, type PrayerSchedule } from "@/lib/prayer-utils";
import { isTarawihTime } from "@/lib/ramadan";
import type { SettingsRow } from "@/lib/settings.functions";

interface Props {
  times: PrayerSchedule;
  settings: SettingsRow;
}

const IQAMAH_PRAYERS = [
  { key: "subuh",   label: "Subuh",   iqKey: "iqamah_subuh"   },
  { key: "zohor",   label: "Zohor",   iqKey: "iqamah_zohor"   },
  { key: "asar",    label: "Asar",    iqKey: "iqamah_asar"    },
  { key: "maghrib", label: "Maghrib", iqKey: "iqamah_maghrib" },
  { key: "isyak",   label: "Isyak",   iqKey: "iqamah_isyak"   },
] as const;

const BANNER_SECONDS = 30;

type Phase = "hidden" | "banner" | "countdown" | "blackout";

function playBeep() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const go = () => {
      [0, 0.45, 0.9].forEach((t) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.connect(g);
        g.connect(ctx.destination);
        osc.frequency.value = 880;
        osc.type = "sine";
        g.gain.setValueAtTime(0.6, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.38);
        osc.start(ctx.currentTime + t);
        osc.stop(ctx.currentTime + t + 0.4);
      });
    };
    ctx.state === "suspended" ? ctx.resume().then(go).catch(() => {}) : go();
  } catch {}
}

export function IqamahOverlay({ times, settings }: Props) {
  const [phase, setPhase] = useState<Phase>("hidden");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [activeLabel, setActiveLabel] = useState("");
  const [withTarawih, setWithTarawih] = useState(false);

  const timesRef = useRef(times);
  const settingsRef = useRef(settings);
  timesRef.current = times;
  settingsRef.current = settings;

  const beepedRef = useRef<string>("");

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const s = settingsRef.current;
      const t = timesRef.current;
      const blackoutSecs = Number(s.blackout_seconds ?? 120);

      for (const { key, label, iqKey } of IQAMAH_PRAYERS) {
        const prayerAt = parseTimeToToday((t as any)[key]);
        const bannerEnd = new Date(prayerAt.getTime() + BANNER_SECONDS * 1_000);
        const name = key === "zohor" && now.getDay() === 5 ? "Jumaat" : label;

        if (now >= prayerAt && now < bannerEnd) {
          setActiveLabel(name);
          setPhase("banner");
          return;
        }

        const iqMins = Number(s[iqKey as keyof SettingsRow] ?? 0);
        if (!iqMins) continue;

        const iqamahAt = new Date(prayerAt.getTime() + iqMins * 60_000);
        const blackoutEnd = new Date(iqamahAt.getTime() + blackoutSecs * 1_000);

        if (now >= prayerAt && now < iqamahAt) {
          setPhase("countdown");
          setSecondsLeft(Math.floor((iqamahAt.getTime() - now.getTime()) / 1000));
          setActiveLabel(name);
          setWithTarawih(key === "isyak" && isTarawihTime(t, s, blackoutEnd));
          return;
        }

        if (now >= iqamahAt && now < blackoutEnd) {
          if (beepedRef.current !== key) {
            beepedRef.current = key;
            playBeep();
          }
          setPhase("blackout");
          return;
        }
      }

      beepedRef.current = "";
      setPhase("hidden");
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  if (phase === "hidden") return null;

  if (phase === "blackout") {
    return <div className="fixed inset-0 z-[9999] bg-black" />;
  }

  if (phase === "banner") {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70">
        <div className="max-w-[85vw] rounded-2xl border border-gold/40 bg-background px-16 py-12 text-center shadow-elegant">
          <p className="text-5xl font-bold leading-snug text-foreground">
            Telah masuk waktu solat fardu <span className="text-gold">{activeLabel}</span> bagi
            kawasan Gombak dan kawasan yang sewaktu dengannya.
          </p>
          <p className="mt-8 text-3xl font-semibold text-gold">
            Sila senyapkan telefon bimbit dan bersedia untuk solat.
          </p>
        </div>
      </div>
    );
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(Math.floor(secondsLeft % 60)).padStart(2, "0");

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70">
      <div className="rounded-2xl border border-gold/40 bg-background px-16 py-10 text-center shadow-elegant">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Iqamah</p>
        <p className="mt-1 text-4xl font-bold text-foreground">{activeLabel}</p>
        <p className="mt-4 font-display text-8xl font-extrabold tabular-nums text-gold">
          {mins}:{secs}
        </p>
        <p className="mt-3 text-base text-muted-foreground">
          Bersedia untuk solat {activeLabel} berjemaah{withTarawih && " dan solat Tarawih"}
        </p>
      </div>
    </div>
  );
}
