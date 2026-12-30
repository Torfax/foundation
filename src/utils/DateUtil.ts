import { DayOfWeek } from "../types/DayOfWeek";

const dayMap: Record<number, DayOfWeek> = {
  0: DayOfWeek.SUNDAY,
  1: DayOfWeek.MONDAY,
  2: DayOfWeek.TUESDAY,
  3: DayOfWeek.WEDNESDAY,
  4: DayOfWeek.THURSDAY,
  5: DayOfWeek.FRIDAY,
  6: DayOfWeek.SATURDAY
};

/** La fecha y la hora de reloj de un instante en una zona, leídas como si fueran UTC. */
function wallClock(date: Date, timezone: string): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(date);
  const part = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return new Date(Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute")));
}

/**
 * Día de la semana de un instante. Con `timezone` (IANA), en esa zona; sin ella, en la del
 * proceso: un servidor en UTC lee como lunes un domingo a las 20:00 de América.
 */
export function getDayOfWeek(date: Date, timezone?: string): DayOfWeek {
  return dayMap[timezone ? wallClock(date, timezone).getUTCDay() : date.getDay()];
}

/**
 * Convierte una hora en formato "HH:MM" a minutos
 */
export function parseTimeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** Minutos del día de un instante. Con `timezone`, en esa zona; sin ella, en la del proceso. */
export function dateToMinutes(date: Date, timezone?: string): number {
  if (!timezone) return date.getHours() * 60 + date.getMinutes();
  const local = wallClock(date, timezone);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
}

/**
 * Compara si una fecha está dentro de un rango horario
 */
export function isTimeInRange(
  date: Date,
  startTime: string,
  endTime: string,
  timezone?: string
): boolean {
  const timeMinutes = dateToMinutes(date, timezone);
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = parseTimeToMinutes(endTime);

  return timeMinutes >= startMinutes && timeMinutes <= endMinutes;
}


/**
 * Obtiene todos los días de la semana como array
 */
export function getAllDaysOfWeek(): DayOfWeek[] {
  return Object.values(DayOfWeek);
}

/**
 * Verifica si un día específico está en un array de días permitidos
 */
export function isDayAllowed(
  date: Date,
  allowedDays: DayOfWeek[],
  timezone?: string
): boolean {
  const dayOfWeek = getDayOfWeek(date, timezone);
  return allowedDays.includes(dayOfWeek);
}
