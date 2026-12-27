import type { LocalDate, MonthKey } from "./models";

export function isLocalDate(value: unknown): value is LocalDate {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

export function isMonthKey(value: unknown): value is MonthKey {
  return typeof value === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function monthOf(date: LocalDate): MonthKey {
  if (!isLocalDate(date)) {
    throw new RangeError("Invalid date.");
  }

  return date.slice(0, 7);
}

export function today(now: Date = new Date()): LocalDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function weekRange(date: LocalDate): {
  start: LocalDate;
  end: LocalDate;
} {
  if (!isLocalDate(date)) {
    throw new RangeError("Invalid date.");
  }

  const start = new Date(`${date}T00:00:00Z`);
  const offset = (start.getUTCDay() + 1) % 7;

  start.setUTCDate(start.getUTCDate() - offset);

  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);

  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}