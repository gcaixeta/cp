"use client"

import { useState } from "react"
import { CalendarIcon } from "lucide-react"
import { ptBR } from "react-day-picker/locale"
import type { Control, FieldPath, FieldValues } from "react-hook-form"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatDate, toDate, toIso } from "@/lib/dates"
import { cn } from "@/lib/utils"

interface DateFieldProps<T extends FieldValues> {
  control: Control<T>
  /** The value is YYYY-MM-DD, or "" when there is no date */
  name: FieldPath<T>
  label: string
  placeholder?: string
  description?: string
  /** First day allowed, YYYY-MM-DD */
  min?: string
  /** Lets the date be removed */
  clearable?: boolean
  hideLabel?: boolean
}

export function DateField<T extends FieldValues>({
  control, name, label, placeholder = "Escolha a data", description, min, clearable, hideLabel,
}: DateFieldProps<T>) {
  const [open, setOpen] = useState(false)
  const year = new Date().getFullYear()

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="min-w-0">
          <FormLabel className={cn(hideLabel && "sr-only")}>{label}</FormLabel>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <FormControl>
                <Button
                  type="button"
                  variant="outline"
                  className={cn("h-[46px] w-full justify-between rounded-lg px-3.5 text-base font-medium has-[>svg]:px-3.5", !field.value && "text-muted-foreground")}
                >
                  {field.value ? formatDate(field.value) : placeholder}
                  <CalendarIcon className="size-4 opacity-60" aria-hidden />
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                locale={ptBR}
                captionLayout="dropdown"
                startMonth={new Date(min ? year : 2015, 0)}
                endMonth={new Date(year + 10, 11)}
                defaultMonth={field.value ? toDate(field.value) : undefined}
                selected={field.value ? toDate(field.value) : undefined}
                disabled={min ? { before: toDate(min) } : undefined}
                onSelect={(date) => {
                  if (date) field.onChange(toIso(date))
                  setOpen(false)
                }}
              />
              {clearable && field.value && (
                <div className="border-t p-2">
                  <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => { field.onChange(""); setOpen(false) }}>
                    Remover data
                  </Button>
                </div>
              )}
            </PopoverContent>
          </Popover>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
