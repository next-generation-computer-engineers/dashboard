import type { ClassEntity, Session } from "@/types";
import { localDateKey } from "@/lib/calendar";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** Dates (YYYY-MM-DD) with no class even if inside the session range. */
function skippedDates(cls: ClassEntity): string[] {
  // The Christmas sheet notes "no class Jan 1" in the date range label.
  if (/no class jan 1/i.test(cls.dateRange)) return ["2027-01-01"];
  return [];
}

/** True if the class has a meeting on this local calendar day. */
export function classMeetsOn(
  cls: ClassEntity,
  session: Session | undefined,
  day: Date
): boolean {
  if (cls.status !== "active") return false;
  const key = localDateKey(day);
  if (session && (key < session.startDate || key > session.endDate)) {
    return false;
  }
  if (skippedDates(cls).includes(key)) return false;
  if (/^daily$/i.test(cls.dayOfWeek)) return true;
  return cls.dayOfWeek === DAY_NAMES[day.getDay()];
}

/** The next calendar day (today included) on which the class meets, or null if over. */
export function nextMeetingDay(
  cls: ClassEntity,
  session: Session | undefined,
  from: Date = new Date()
): Date | null {
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  for (let i = 0; i < 400; i++) {
    if (classMeetsOn(cls, session, d)) return new Date(d);
    d.setDate(d.getDate() + 1);
    if (session && localDateKey(d) > session.endDate) return null;
  }
  return null;
}

/** A session that hasn't finished yet (ignores past sessions like Fall). */
export function isSessionCurrentOrUpcoming(
  session: Session | undefined,
  today: Date = new Date()
): boolean {
  if (!session) return false;
  return session.endDate >= localDateKey(today);
}

/** Start/end instants for a meeting day. Sessions run on Pacific time (PST in winter). */
export function meetingTimes(cls: ClassEntity, day: Date) {
  const key = localDateKey(day);
  const start = new Date(`${key}T${cls.timeStart || "16:00"}:00-08:00`);
  const end = new Date(`${key}T${cls.timeEnd || "18:00"}:00-08:00`);
  return { start, end };
}

export function formatTimeRange(cls: ClassEntity): string {
  const f = (t?: string) => {
    if (!t) return "";
    const [h, m] = t.split(":").map(Number);
    const ap = h >= 12 ? "PM" : "AM";
    const hh = h % 12 || 12;
    return m ? `${hh}:${String(m).padStart(2, "0")} ${ap}` : `${hh} ${ap}`;
  };
  if (!cls.timeStart) return "";
  return `${f(cls.timeStart)}–${f(cls.timeEnd)} PT`;
}
