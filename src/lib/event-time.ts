export function parseDateTimeInTimezone(
  dateTimeStr: string,
  timeZone: string,
): Date {
  const [datePart, timePart] = dateTimeStr.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hours, minutes] = timePart.split(":").map(Number);

  const utcDate = new Date(Date.UTC(year, month - 1, day, hours, minutes));

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false,
  });

  function wallTimeAt(date: Date) {
    const parts = Object.fromEntries(
      formatter.formatToParts(date).map((part) => [part.type, part.value]),
    );
    return Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour === "24" ? "00" : parts.hour),
      Number(parts.minute),
    );
  }

  const target = utcDate.getTime();
  let guess = new Date(target + (target - wallTimeAt(utcDate)));
  const correction = target - wallTimeAt(guess);
  if (correction) guess = new Date(guess.getTime() + correction);
  if (wallTimeAt(guess) !== target)
    throw new Error("Choose an Eastern time outside the daylight-saving gap.");
  return guess;
}

export function parseDateTimeInLocal(dateTimeStr: string): Date {
  if (!dateTimeStr || !dateTimeStr.includes("T")) return new Date(NaN);
  const [datePart, timePart] = dateTimeStr.split("T");
  if (!datePart || !timePart) return new Date(NaN);
  const [year, month, day] = datePart.split("-").map(Number);
  const [hours, minutes] = timePart.split(":").map(Number);
  if ([year, month, day, hours, minutes].some((n) => !Number.isFinite(n))) {
    return new Date(NaN);
  }
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

export function formatUtcToLocal(utcDateString: string): string {
  const date = new Date(utcDateString);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function formatUtcToTimezone(
  utcDateString: string,
  timeZone: string,
): string {
  const date = new Date(utcDateString);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const p: Record<string, string> = {};
  parts.forEach((part) => (p[part.type] = part.value));

  const hourStr = p.hour === "24" ? "00" : p.hour;
  return `${p.year}-${p.month}-${p.day}T${hourStr}:${p.minute}`;
}
