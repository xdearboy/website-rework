import { cn } from '@/shared/lib/utils';
import { useWinterTheme } from '@/shared/lib/winterTheme';
import { Snowflake } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function WinterToggle() {
  const { i18n } = useTranslation();
  const [enabled, toggle] = useWinterTheme();
  const isEn = i18n.resolvedLanguage?.startsWith('en');
  const label = isEn
    ? enabled
      ? 'Disable winter theme'
      : 'Enable winter theme'
    : enabled
      ? 'Выключить новогодний режим'
      : 'Включить новогодний режим';

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      aria-label={label}
      title={label}
      className={cn(
        'flex size-[34px] items-center justify-center rounded-full border bg-card/70 font-mono shadow-sm backdrop-blur-sm transition-colors duration-200',
        enabled
          ? 'border-sky-300/45 text-sky-300 hover:bg-sky-300/15'
          : 'border-border text-muted-foreground hover:text-foreground'
      )}
    >
      <Snowflake className="size-3.5" aria-hidden="true" />
    </button>
  );
}
