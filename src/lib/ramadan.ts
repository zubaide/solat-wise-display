import { parseTimeToToday, type PrayerSchedule } from "@/lib/prayer-utils";
import type { SettingsRow } from "@/lib/settings.functions";

type RamadanSettings = Pick<
  SettingsRow,
  "ramadan_start" | "ramadan_end" | "tarawih_minutes" | "iqamah_isyak" | "blackout_seconds"
>;

function dateKL(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isTarawihTime(times: PrayerSchedule, s: RamadanSettings, now: Date): boolean {
  if (!s.ramadan_start || !s.ramadan_end) return false;
  const today = dateKL(now);
  if (today < shiftDate(s.ramadan_start, -1) || today > shiftDate(s.ramadan_end, -1)) return false;

  const iqamahMinutes = Number(s.iqamah_isyak ?? 0);
  const blackoutSeconds = iqamahMinutes ? Number(s.blackout_seconds ?? 120) : 0;
  const startAt = parseTimeToToday(times.isyak).getTime() + iqamahMinutes * 60_000 + blackoutSeconds * 1_000;
  const endAt = startAt + Number(s.tarawih_minutes ?? 90) * 60_000;
  return now.getTime() >= startAt && now.getTime() < endAt;
}

export function isRamadanTheme(times: PrayerSchedule, s: RamadanSettings, now: Date): boolean {
  if (!s.ramadan_start || !s.ramadan_end) return false;
  const today = dateKL(now);
  if (today >= s.ramadan_start && today <= s.ramadan_end) return true;
  return today === shiftDate(s.ramadan_start, -1) && now >= parseTimeToToday(times.maghrib);
}
