/** Client/server-safe journey helpers. No UTC slicing of local date inputs. */
export type Journey = {
  start?: string;
  end?: string;
  pickup?: string;
  dropoff?: string;
};

export function toDateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}
export function buildISO(date: string, time = "09:00") {
  if (!date || !time) return "";
  const parsed = new Date(`${date}T${time}`);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : "";
}
export function validDate(value?: string): value is string {
  return !!value && Number.isFinite(new Date(value).getTime());
}
export function journeyQuery(journey?: Journey) {
  const params = new URLSearchParams();
  if (validDate(journey?.start)) params.set("start", journey.start);
  if (validDate(journey?.end)) params.set("end", journey.end);
  if (journey?.pickup) params.set("pickup", journey.pickup.slice(0, 200));
  if (journey?.dropoff) params.set("dropoff", journey.dropoff.slice(0, 200));
  return params.size ? `?${params.toString()}` : "";
}
