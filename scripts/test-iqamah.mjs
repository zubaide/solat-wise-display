import Database from "better-sqlite3";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ZONE = "SGR01";
const SHOW_SECONDS = 10;
const LOAD_WAIT_SECONDS = 6;

const mode = process.argv[2] === "blackout" ? "blackout" : "countdown";

const PRAYERS = [
  { iq: "iqamah_subuh", json: "fajr" },
  { iq: "iqamah_zohor", json: "dhuhr" },
  { iq: "iqamah_asar", json: "asr" },
  { iq: "iqamah_maghrib", json: "maghrib" },
  { iq: "iqamah_isyak", json: "isha" },
];
const MONTHS = [
  ["jan"],
  ["feb"],
  ["mar"],
  ["apr"],
  ["may", "mei"],
  ["jun"],
  ["jul"],
  ["aug", "ogo"],
  ["sep"],
  ["oct", "okt"],
  ["nov"],
  ["dec", "dis"],
];
const COLUMNS = [...PRAYERS.map((p) => p.iq), "blackout_seconds"];

const sleep = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

function reloadKiosk() {
  try {
    execFileSync("wtype", ["-k", "F5"], {
      env: { ...process.env, XDG_RUNTIME_DIR: "/run/user/1000", WAYLAND_DISPLAY: "wayland-0" },
      stdio: "ignore",
    });
  } catch {
    console.log("Could not reload the kiosk with wtype.");
  }
}

function timeToday(hms) {
  const [h, m, s] = hms.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, s, 0);
  return d;
}

function isSameDay(dateText, d) {
  const [dd, mon, yyyy] = dateText.split("-");
  return (
    Number(dd) === d.getDate() &&
    Number(yyyy) === d.getFullYear() &&
    MONTHS[d.getMonth()].includes(mon.toLowerCase().slice(0, 3))
  );
}

const now = new Date();
const jsonPath = fileURLToPath(new URL(`../data/prayer-times/${ZONE}-${now.getFullYear()}.json`, import.meta.url));
const day = JSON.parse(readFileSync(jsonPath, "utf8")).prayerTime.find((d) => isSameDay(d.date, now));

if (!day) {
  console.log(`No prayer times found for ${now.toDateString()}`);
  process.exit(1);
}

const passed = PRAYERS.map((p) => ({ ...p, at: timeToday(day[p.json]) })).filter((p) => p.at <= now);

if (!passed.length) {
  console.log("No prayer has started yet today. Run this after Subuh.");
  process.exit(1);
}

const last = passed.at(-1);
const elapsedMinutes = Math.floor((now - last.at) / 60000);
const iqamahMinutes = mode === "countdown" ? elapsedMinutes + 5 : elapsedMinutes;

if (iqamahMinutes < 1) {
  console.log("That prayer started less than a minute ago. Try again in a moment.");
  process.exit(1);
}

const db = new Database(fileURLToPath(new URL("../data/mosque.db", import.meta.url)));
db.pragma("busy_timeout = 5000");

const original = db.prepare(`SELECT ${COLUMNS.join(", ")} FROM mosque_settings LIMIT 1`).get();
console.log("Original values:", JSON.stringify(original));

const test = { ...original };
for (const p of PRAYERS) test[p.iq] = 0;
test[last.iq] = iqamahMinutes;
if (mode === "blackout") test.blackout_seconds = 120;

function write(values) {
  const sets = COLUMNS.map((c) => `${c} = @${c}`).join(", ");
  db.prepare(`UPDATE mosque_settings SET ${sets}`).run(values);
}

let restored = false;
function restore() {
  if (restored) return;
  restored = true;
  write(original);
  console.log("Settings restored.");
  reloadKiosk();
}

process.on("SIGINT", () => {
  restore();
  process.exit(0);
});
process.on("SIGTERM", () => {
  restore();
  process.exit(0);
});

write(test);
console.log(`Testing ${mode} using ${last.json} (iqamah ${iqamahMinutes} min). Reloading kiosk...`);
reloadKiosk();
await sleep(LOAD_WAIT_SECONDS);
console.log(`Overlay should be visible now for ${SHOW_SECONDS} seconds.`);
await sleep(SHOW_SECONDS);
restore();
db.close();
