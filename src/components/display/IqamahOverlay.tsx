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

const AZAN_COUNTDOWN_SECONDS = 15;
const BANNER_SECONDS = 20;

const OVERLAY = "fixed inset-0 z-[9999] flex items-center justify-center bg-black/70";
const CARD =
  "relative flex w-[1500px] max-w-[90vw] flex-col items-center gap-[36px] rounded-[40px] border-2 border-gold/40 bg-background px-[96px] py-[72px] text-center shadow-elegant";

type Phase = "hidden" | "azan" | "banner" | "countdown" | "blackout";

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
        const azanFrom = new Date(prayerAt.getTime() - AZAN_COUNTDOWN_SECONDS * 1_000);
        const bannerEnd = new Date(prayerAt.getTime() + BANNER_SECONDS * 1_000);
        const name = key === "zohor" && now.getDay() === 5 ? "Jumaat" : label;

        if (now >= azanFrom && now < prayerAt) {
          setActiveLabel(name);
          setSecondsLeft(Math.ceil((prayerAt.getTime() - now.getTime()) / 1000));
          setPhase("azan");
          return;
        }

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
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, []);

  if (phase === "hidden") return null;

  if (phase === "blackout") {
    return <div className="fixed inset-0 z-[9999] bg-black" />;
  }

  if (phase === "azan") {
    return (
      <div className={OVERLAY}>
        <div className={CARD}>
          <p className="text-[96px] font-extrabold leading-tight text-foreground">{activeLabel}</p>
          <p className="font-display text-[300px] font-extrabold leading-none tabular-nums text-gold">
            {secondsLeft}
          </p>
        </div>
      </div>
    );
  }

  if (phase === "banner") {
    return (
      <div className={OVERLAY}>
        <style>{"@keyframes frame-blink { 50% { opacity: 0; } }"}</style>
        <div className={CARD}>
          <div
            className="absolute inset-0 rounded-[40px] border-[12px] border-gold"
            style={{ animation: "frame-blink 1s step-end infinite" }}
          />
          <p className="text-[72px] font-bold leading-snug text-foreground">
            Telah masuk waktu solat fardu <span className="text-gold">{activeLabel}</span> bagi
            kawasan Gombak dan kawasan yang sewaktu dengannya.
          </p>
          <p className="text-[48px] font-semibold leading-snug text-gold">
            Sila senyapkan telefon bimbit dan bersedia untuk solat.
          </p>
        </div>
      </div>
    );
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(Math.floor(secondsLeft % 60)).padStart(2, "0");

  return (
    <div className={OVERLAY}>
      <div className={CARD}>
        <p className="text-[34px] font-bold uppercase tracking-[0.3em] text-gold">Iqamah</p>
        <p className="text-[96px] font-extrabold leading-tight text-foreground">{activeLabel}</p>
        <p className="font-display text-[260px] font-extrabold leading-none tabular-nums text-gold">
          {mins}:{secs}
        </p>
        <p className="text-[54px] font-bold leading-snug text-foreground">
          Bersedia untuk solat {activeLabel} berjemaah{withTarawih && " dan solat Tarawih"}
        </p>
        <p className="text-[44px] font-medium leading-snug text-gold">
          Perbanyakkan doa, waktu antara azan dan iqamah amat mustajab.
        </p>
      </div>
    </div>
  );
}
