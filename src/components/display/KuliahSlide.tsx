import type { CSSProperties } from "react";
import { CalendarDays, Clock } from "lucide-react";
import type { KuliahRow } from "@/lib/kuliah.functions";
import { klToday, getDaysLeft, formatGregorianDate } from "@/lib/islamic-events.functions";

interface Props {
  kuliah: KuliahRow;
}

const DEEP_GREEN = "#06281d";
const GOLD_DARK = "#b8860b";
const PHOTO_FADE = "linear-gradient(to right, transparent 0%, black 40%)";

const rem = (base: number, percent: number) => `${(base * (percent || 100)) / 100}rem`;

function ForkSpoon({ style }: { style: CSSProperties }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-shrink-0"
      style={style}
    >
      <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
      <path d="M7 2v20" />
      <ellipse cx="18" cy="7" rx="3" ry="5" />
      <path d="M18 12v10" />
    </svg>
  );
}

export function KuliahSlide({ kuliah }: Props) {
  const today = klToday();
  const daysLeft = getDaysLeft(kuliah.date, today);
  const isToday = daysLeft === 0;
  const isNear = daysLeft > 0 && daysLeft <= 3;
  const hasPhoto = !!kuliah.speaker_photo_url;
  const hasSpeaker = !!kuliah.speaker;
  const dateIcon = { width: rem(2.5, kuliah.date_size), height: rem(2.5, kuliah.date_size), color: GOLD_DARK };
  const timeIcon = { width: rem(2.5, kuliah.time_size), height: rem(2.5, kuliah.time_size), color: GOLD_DARK };
  const extraIcon = { width: rem(2, kuliah.extra_size), height: rem(2, kuliah.extra_size), color: GOLD_DARK };

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden">
      {kuliah.background_url ? (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `url(${kuliah.background_url})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{ background: "radial-gradient(ellipse at 55% 35%, #0e2248 0%, #050d1e 100%)" }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/65 to-black/35" />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {hasPhoto && (
          <img
            src={kuliah.speaker_photo_url}
            alt={kuliah.speaker}
            className="absolute inset-y-0 right-0 h-full w-[46%] object-cover object-top"
            style={{ WebkitMaskImage: PHOTO_FADE, maskImage: PHOTO_FADE }}
          />
        )}

        <div
          className={[
            "relative z-10 flex flex-col overflow-hidden py-8 pl-24 pr-12",
            hasPhoto ? "w-[56%]" : "w-full max-w-5xl",
          ].join(" ")}
        >
          <div className="my-auto flex flex-col items-start">
            <h1
              className="break-words font-display font-extrabold uppercase leading-[1.1] text-gold drop-shadow-lg"
              style={{ fontSize: rem(5, kuliah.title_size) }}
            >
              {kuliah.title}
            </h1>

            <div
              className={[
                "mt-8 rounded-2xl border-2 px-12 py-3",
                isToday
                  ? "border-gold bg-gold/10 shadow-gold"
                  : isNear
                    ? "animate-pulse border-gold bg-gold/10"
                    : "border-white/25 bg-white/5",
              ].join(" ")}
            >
              <p
                className={[
                  "font-display font-extrabold tracking-wide",
                  isToday || isNear ? "text-gold" : "text-white",
                ].join(" ")}
                style={{ fontSize: rem(3.5, kuliah.countdown_size) }}
              >
                {isToday ? "Hari Ini! ✨" : daysLeft === 1 ? "Esok!" : `${daysLeft} hari lagi`}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 flex flex-shrink-0 border-t-4 border-gold">
        <div
          className={[
            "flex flex-col gap-2 bg-white px-24 py-6",
            hasSpeaker ? "w-[58%]" : "w-full",
          ].join(" ")}
          style={{ color: DEEP_GREEN }}
        >
          <div className="flex items-center gap-4">
            <CalendarDays className="flex-shrink-0" style={dateIcon} />
            <span
              className="font-bold leading-tight"
              style={{ fontSize: rem(2.25, kuliah.date_size) }}
            >
              {formatGregorianDate(kuliah.date)}
            </span>
          </div>
          {kuliah.time_text && (
            <div className="flex items-center gap-4">
              <Clock className="flex-shrink-0" style={timeIcon} />
              <span
                className="font-bold leading-tight"
                style={{ fontSize: rem(2.25, kuliah.time_size) }}
              >
                {kuliah.time_text}
              </span>
            </div>
          )}
          {kuliah.extra_text && (
            <div className="flex items-center gap-4">
              <ForkSpoon style={extraIcon} />
              <p
                className="font-semibold leading-snug"
                style={{ fontSize: rem(1.75, kuliah.extra_size) }}
              >
                {kuliah.extra_text}
              </p>
            </div>
          )}
        </div>

        {hasSpeaker && (
          <div
            className="flex flex-1 flex-col justify-center px-14 py-6"
            style={{ backgroundColor: DEEP_GREEN }}
          >
            <p className="text-white/70" style={{ fontSize: rem(1.5, kuliah.speaker_size) }}>
              Penceramah
            </p>
            <p
              className="font-bold leading-tight text-gold"
              style={{ fontSize: rem(3, kuliah.speaker_size) }}
            >
              {kuliah.speaker}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
