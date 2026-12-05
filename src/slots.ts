import { addDays, datesFrom, daysBetween, instantOf, localDate, weekdayOf, type LocalDate } from "./time.js";

export type Interval = { start: number; end: number };

export type Hours = { weekday: number; start: number; end: number };

export type Person = {
  id: number;
  hours: readonly Hours[];
  blocked: readonly Interval[];
};

export type Rules = {
  tz: string;
  minNoticeMinutes: number;
  windowDays: number;
  stepMinutes: number;
};

export type Service = { duration: number; bufferAfter: number };

export type Slot = { start: number; end: number; people: number[] };

const MIN = 60_000;

export const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

const startsOn = (date: LocalDate, hours: readonly Hours[], service: Service, rules: Rules) =>
  hours
    .filter((h) => h.weekday === weekdayOf(date) && h.end - h.start >= service.duration)
    .flatMap((h) =>
      Array.from({ length: Math.floor((h.end - h.start - service.duration) / rules.stepMinutes) + 1 }, (_, i) => h.start + i * rules.stepMinutes).map((m) => ({
        start: instantOf(date, m, rules.tz),
        end: instantOf(date, m + service.duration, rules.tz),
      })),
    );

const fits = (slot: Interval, service: Service, blocked: readonly Interval[]) => {
  const held = { start: slot.start, end: slot.end + service.bufferAfter * MIN };
  return !blocked.some((b) => overlaps(held, b));
};

export const bookable = (rules: Rules, now: number): Interval => ({
  start: now + rules.minNoticeMinutes * MIN,
  end: now + rules.windowDays * 86_400_000,
});

export const freeSlots = (service: Service, people: readonly Person[], rules: Rules, now: number, from: LocalDate, to: LocalDate): Slot[] => {
  const window = bookable(rules, now);
  const dates = datesFrom(from, daysBetween(from, to) + 1);
  const open = people.flatMap((person) =>
    dates.flatMap((date) =>
      startsOn(date, person.hours, service, rules)
        .filter((s) => s.start >= window.start && s.start <= window.end && fits(s, service, person.blocked))
        .map((s) => ({ ...s, person: person.id })),
    ),
  );
  return [...Map.groupBy(open, (s) => s.start).values()]
    .map((same) => ({ start: same[0].start, end: same[0].end, people: same.map((s) => s.person) }))
    .sort((a, b) => a.start - b.start);
};

export const byDate = (slots: readonly Slot[], tz: string): ReadonlyMap<LocalDate, Slot[]> => Map.groupBy(slots, (s) => localDate(s.start, tz));

export const planningRange = (from: LocalDate, to: LocalDate): [LocalDate, LocalDate] => [addDays(from, -1), addDays(to, 1)];

export const choosePerson = (free: readonly number[], loadThatDay: ReadonlyMap<number, number>): number | undefined =>
  [...free].sort((a, b) => (loadThatDay.get(a) ?? 0) - (loadThatDay.get(b) ?? 0) || a - b)[0];
