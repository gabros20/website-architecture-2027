/** Whether this names a time zone, such as Europe/Budapest. */
export function isZone(zone: string) {
  try {
    return !!new Intl.DateTimeFormat("en", { timeZone: zone });
  } catch {
    return false;
  }
}

/** The day and the time on a clock there: { weekday: "Thursday", date: "2026-12-24", time: "04:10" }. */
export function clockIn(zone: string, at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    weekday: "long",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const of = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)!.value;
  return {
    weekday: of("weekday"),
    date: `${of("year")}-${of("month")}-${of("day")}`,
    time: `${of("hour")}:${of("minute")}`,
  };
}

/** For the model, which has no clock: "Thursday, 2026-12-24, 04:10 (Europe/Budapest)". */
export function nowIn(zone: string, at = new Date()) {
  const { weekday, date, time } = clockIn(zone, at);
  return `${weekday}, ${date}, ${time} (${zone})`;
}
