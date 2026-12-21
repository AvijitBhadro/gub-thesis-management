export function demoScheduleClock(now = Date.now()) {
  const minute = Math.floor(now / 60_000) * 60_000;
  return days => new Date(minute + days * 86_400_000);
}
