import type { Money } from "./models";

export function isMoney(value: unknown): value is Money {
  return typeof value === "number" && Number.isSafeInteger(value);
}

export function isPositiveMoney(value: unknown): value is Money {
  return isMoney(value) && value > 0;
}

export function parseMoney(input: string): Money | null {
  const match = input.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/);

  if (!match) {
    return null;
  }

  const [, whole, fraction = ""] = match;
  const amount = Number(whole + fraction.padEnd(2, "0"));

  return isMoney(amount) ? amount : null;
}

export function formatMoney(amount: Money): string {
  if (!isMoney(amount)) {
    throw new RangeError("Invalid monetary amount.");
  }

  const absolute = Math.abs(amount);
  const paisa = absolute % 100;
  const taka = (absolute - paisa) / 100;

  const formatted = new Intl.NumberFormat("en-BD").format(taka);
  const sign = amount < 0 ? "-" : "";

  return `${sign}৳${formatted}.${String(paisa).padStart(2, "0")}`;
}

export function sumMoney(amounts: readonly Money[]): Money {
  return amounts.reduce((total, amount) => {
    const result = total + amount;

    if (!isMoney(amount) || !isMoney(result)) {
      throw new RangeError("Invalid monetary calculation.");
    }

    return result;
  }, 0);
}