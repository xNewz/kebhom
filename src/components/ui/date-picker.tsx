"use client";

import * as React from "react";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function parseLocalDate(ymd?: string): Date | undefined {
  if (!ymd) return undefined;
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d);
}

export function formatThaiDate(date: Date): string {
  return `${format(date, "d MMM", { locale: th })} ${date.getFullYear() + 543}`;
}

export function formatThaiCaption(month: Date): string {
  return `${format(month, "MMMM", { locale: th })} ${month.getFullYear() + 543}`;
}

interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  defaultMonth?: Date;
  disabled?: (date: Date) => boolean;
  className?: string;
  ariaLabel?: string;
}

export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "เลือกวันที่",
  defaultMonth,
  disabled,
  className,
  ariaLabel,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parseLocalDate(value);

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-label={ariaLabel}
          className={cn(
            "w-full h-10 justify-start gap-2 rounded-md bg-background font-normal tabular-nums",
            className
          )}
        >
          <CalendarIcon className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className={cn("truncate", selected ? "text-foreground" : "text-muted-foreground")}>
            {selected ? formatThaiDate(selected) : placeholder}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto max-w-[calc(100vw-24px)] p-0"
        align="start"
        side="bottom"
        collisionPadding={12}
      >
        <Calendar
          mode="single"
          locale={th}
          selected={selected}
          defaultMonth={selected || defaultMonth}
          disabled={disabled}
          formatters={{ formatCaption: formatThaiCaption }}
          onSelect={(d) => {
            onChange(d ? format(d, "yyyy-MM-dd") : "");
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
