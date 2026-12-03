export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  isToday: boolean;
}

export interface MonthDay {
  month: number; // 1-12
  day: number; // 1-31
}

// Set to `{ month, day }` (e.g. `{ month: 12, day: 15 }`) to show the birthday countdown.
export const OWNER_BIRTHDAY: MonthDay | null = { month: 12, day: 29 };

export function computeCountdown(target: Date, now: Date): CountdownParts {
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) {
    return { days: 0, hours: 0, minutes: 0, isToday: true };
  }

  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  return { days, hours, minutes, isToday: false };
}

export function getNewYearCountdown(now: Date = new Date()): {
  isHolidayWeek: boolean;
  year: number;
  parts: CountdownParts;
} {
  const month = now.getMonth();
  const day = now.getDate();

  if (month === 0 && day <= 7) {
    return {
      isHolidayWeek: true,
      year: now.getFullYear(),
      parts: { days: 0, hours: 0, minutes: 0, isToday: true },
    };
  }

  const nextYear = now.getFullYear() + 1;
  const target = new Date(nextYear, 0, 1, 0, 0, 0, 0);
  return {
    isHolidayWeek: false,
    year: nextYear,
    parts: computeCountdown(target, now),
  };
}

export function getBirthdayCountdown(birthday: MonthDay, now: Date = new Date()): CountdownParts {
  const isToday = now.getMonth() + 1 === birthday.month && now.getDate() === birthday.day;
  if (isToday) {
    return { days: 0, hours: 0, minutes: 0, isToday: true };
  }

  let target = new Date(now.getFullYear(), birthday.month - 1, birthday.day, 0, 0, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target = new Date(now.getFullYear() + 1, birthday.month - 1, birthday.day, 0, 0, 0, 0);
  }

  return computeCountdown(target, now);
}
