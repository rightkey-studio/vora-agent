// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
const OFFSET_MS = 8 * 3600 * 1e3;
function beijingDate(instant) {
  const d = new Date(new Date(instant).getTime() + OFFSET_MS);
  return d.toISOString().slice(0, 10);
}
function beijingTime(instant) {
  const d = new Date(new Date(instant).getTime() + OFFSET_MS);
  return d.toISOString().slice(11, 16);
}
function beijingMidnight(date) {
  return new Date(Date.parse(`${date}T00:00:00+08:00`));
}
function addDays(date, days) {
  const t = Date.parse(`${date}T00:00:00Z`) + days * 864e5;
  return new Date(t).toISOString().slice(0, 10);
}
const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
function beijingWeekday(date) {
  return WEEKDAYS[(/* @__PURE__ */ new Date(`${date}T00:00:00Z`)).getUTCDay()];
}
function isoWeekLabel(date) {
  const d = /* @__PURE__ */ new Date(`${date}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const year = d.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(year, 0, 4));
  const firstDay = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDay + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 864e5));
  return `${year}-W${String(week).padStart(2, "0")}`;
}
function isoWeekRange(label) {
  const m = /^(\d{4})-W(\d{2})$/.exec(label);
  if (!m) return null;
  const year = Number(m[1]);
  const week = Number(m[2]);
  if (week < 1 || week > 53) return null;
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const mondayWeek1 = new Date(jan4);
  mondayWeek1.setUTCDate(jan4.getUTCDate() - (jan4.getUTCDay() + 6) % 7);
  const start = new Date(mondayWeek1);
  start.setUTCDate(mondayWeek1.getUTCDate() + (week - 1) * 7);
  const startDate = start.toISOString().slice(0, 10);
  if (isoWeekLabel(startDate) !== label) return null;
  return { start: startDate, end: addDays(startDate, 6) };
}
function isValidDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const t = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === date;
}
function toBeijingIso(instant) {
  const d = new Date(new Date(instant).getTime() + OFFSET_MS);
  return `${d.toISOString().slice(0, 19)}+08:00`;
}
export {
  addDays,
  beijingDate,
  beijingMidnight,
  beijingTime,
  beijingWeekday,
  isValidDate,
  isoWeekLabel,
  isoWeekRange,
  toBeijingIso
};
