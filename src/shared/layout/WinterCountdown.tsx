import {
  OWNER_BIRTHDAY,
  getBirthdayCountdown,
  getNewYearCountdown,
} from '@/shared/lib/winterCountdown';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export default function WinterCountdown() {
  const { i18n } = useTranslation();
  const isEn = i18n.resolvedLanguage?.startsWith('en');
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const ny = getNewYearCountdown(now);
  const bday = OWNER_BIRTHDAY ? getBirthdayCountdown(OWNER_BIRTHDAY, now) : null;

  const nyText = ny.isHolidayWeek
    ? isEn
      ? `happy ${ny.year}!`
      : `с новым ${ny.year} годом!`
    : isEn
      ? `new year in ${ny.parts.days}d ${pad(ny.parts.hours)}h ${pad(ny.parts.minutes)}m`
      : `до нг: ${ny.parts.days}д ${pad(ny.parts.hours)}ч ${pad(ny.parts.minutes)}м`;

  const bdayText = bday
    ? bday.isToday
      ? isEn
        ? 'happy birthday today!'
        : 'сегодня др!'
      : isEn
        ? `birthday in ${bday.days}d ${pad(bday.hours)}h`
        : `до др: ${bday.days}д ${pad(bday.hours)}ч`
    : null;

  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-sky-300/90 tabular-nums">
      <span>{`// ${nyText}`}</span>
      {bdayText && <span className="text-primary/90">{`· ${bdayText}`}</span>}
    </p>
  );
}
