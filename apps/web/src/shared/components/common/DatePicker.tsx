'use client';

import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { CalendarDays, X } from 'lucide-react';
import { enUS } from 'react-day-picker/locale/en-US';
import { vi } from 'react-day-picker/locale/vi';
import { Button } from '@shared/components/ui/button';
import { Calendar } from '@shared/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@shared/components/ui/popover';
import { cn } from '@shared/utils/cn';

interface DatePickerProps {
  /** Id of the field button, so a visible `<Label htmlFor>` points at it. */
  id?: string;
  /** Accessible name of the field button and of the calendar dialog. */
  label: string;
  /** Accessible name of the button that empties the field ("Xoá ngày đi"). */
  clearLabel: string;
  /** The date as `YYYY-MM-DD`, or `''` when none is picked. */
  value: string;
  /** First day that can be picked, `YYYY-MM-DD`. Earlier days are disabled. */
  min?: string;
  /** Last day that can be picked, `YYYY-MM-DD`. Later days are disabled. */
  max?: string;
  isInvalid?: boolean;
  /** Id of the element that holds the field error, when there is one. */
  describedBy?: string;
  /** Called with the picked day as `YYYY-MM-DD`, or `''` when cleared. */
  onChange: (value: string) => void;
}

/** Calendar texts of each app locale (day names, "Chọn tháng", "Chọn năm"). */
const CALENDAR_LOCALES = { vi, en: enUS } as const;

/** Midnight, local time, of a `YYYY-MM-DD` date: the day the calendar shows. */
const toLocalDay = (date: string): Date => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
};

/**
 * The `YYYY-MM-DD` of a day of the calendar, from its local calendar fields:
 * `toISOString` would give the day before in time zones ahead of UTC.
 */
const toIsoDate = (day: Date): string =>
  [
    String(day.getFullYear()).padStart(4, '0'),
    String(day.getMonth() + 1).padStart(2, '0'),
    String(day.getDate()).padStart(2, '0'),
  ].join('-');

/** `2027-01-15` written `15/01/2027`. Plain text, no time zone. */
const toDisplayDate = (date: string): string =>
  date.split('-').reverse().join('/');

/**
 * A date field (REQ-46-11): a button named by `label` that shows "Chọn ngày"
 * or the date as `dd/MM/yyyy`, a calendar in a popover (month and year
 * dropdowns, "Tháng trước" and "Tháng sau") whose days outside `min` to `max`
 * are disabled, and a clear button shown only while there is a date. Each day
 * button is named with its whole date ("Thứ Sáu, ngày 15 tháng 01 năm 2027").
 */
export const DatePicker = ({
  id,
  label,
  clearLabel,
  value,
  min,
  max,
  isInvalid = false,
  describedBy,
  onChange,
}: DatePickerProps) => {
  const t = useTranslations('common.datePicker');
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const fieldRef = useRef<HTMLButtonElement>(null);
  const hasValue = value !== '';
  const selected = hasValue ? toLocalDay(value) : undefined;
  const firstDay = min === undefined ? undefined : toLocalDay(min);
  const lastDay = max === undefined ? undefined : toLocalDay(max);
  const calendarLocale =
    locale in CALENDAR_LOCALES
      ? CALENDAR_LOCALES[locale as keyof typeof CALENDAR_LOCALES]
      : vi;

  /** The month the calendar opens on: the date's, else today's, kept in range. */
  const openingMonth = (): Date => {
    if (selected) return selected;
    const today = new Date();
    if (firstDay && today < firstDay) return firstDay;
    if (lastDay && today > lastDay) return lastDay;
    return today;
  };

  /** A pressed day becomes the date; pressing the picked day again keeps it. */
  const handleSelect = (day: Date | undefined) => {
    if (day) {
      onChange(toIsoDate(day));
    }
    setIsOpen(false);
  };

  const handleClear = () => {
    onChange('');
    // The clear button leaves the page: focus goes back to the field.
    fieldRef.current?.focus();
  };

  return (
    <div className="relative">
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={fieldRef}
            id={id}
            type="button"
            variant="outline"
            aria-label={label}
            aria-invalid={isInvalid}
            aria-describedby={describedBy}
            className={cn(
              'w-full justify-start font-normal',
              hasValue ? 'pr-10' : 'text-muted-foreground',
            )}
          >
            <CalendarDays aria-hidden />
            {hasValue ? toDisplayDate(value) : t('placeholder')}
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label={label} align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            autoFocus
            captionLayout="dropdown"
            locale={calendarLocale}
            selected={selected}
            defaultMonth={openingMonth()}
            startMonth={firstDay}
            endMonth={lastDay}
            disabled={[
              ...(firstDay ? [{ before: firstDay }] : []),
              ...(lastDay ? [{ after: lastDay }] : []),
            ]}
            labels={{
              labelPrevious: () => t('previousMonth'),
              labelNext: () => t('nextMonth'),
              labelDayButton: (day, modifiers) => {
                const name = t('day', {
                  weekday: day.toLocaleDateString(locale, { weekday: 'long' }),
                  day: toIsoDate(day).slice(8, 10),
                  month: toIsoDate(day).slice(5, 7),
                  year: toIsoDate(day).slice(0, 4),
                });
                const dated = modifiers.today
                  ? t('today', { day: name })
                  : name;
                return modifiers.selected
                  ? t('selected', { day: dated })
                  : dated;
              },
            }}
            formatters={{
              // The app's locale, not the browser's: "tháng 1", "January".
              formatMonthDropdown: (month) =>
                month.toLocaleString(locale, { month: 'long' }),
            }}
            onSelect={handleSelect}
          />
        </PopoverContent>
      </Popover>
      {hasValue && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={clearLabel}
          className="absolute top-1/2 right-1 size-7 -translate-y-1/2"
          onClick={handleClear}
        >
          <X aria-hidden />
        </Button>
      )}
    </div>
  );
};
