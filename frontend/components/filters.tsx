"use client"

import { ChevronLeft, ChevronRight, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Client } from "@/lib/api"
import { addMonth, monthLabel } from "@/lib/dates"
import { cn } from "@/lib/utils"

interface FilterChipsProps<T extends string> {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

export function FilterChips<T extends string>({ label, options, value, onChange }: FilterChipsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Button
            key={option.value}
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "font-semibold text-muted-foreground",
              selected && "border-foreground bg-foreground text-white hover:bg-foreground hover:text-white"
            )}
          >
            {option.label}
          </Button>
        )
      })}
    </div>
  )
}

const MAX_CLIENT_CHIPS = 6

interface ClientFilterProps {
  clients: Client[]
  value: string
  onChange: (value: string) => void
  /** Without it, a client must be chosen */
  allLabel?: string
}

/** Chips while the clients fit in a glance, a list when there are many */
export function ClientFilter({ clients, value, onChange, allLabel }: ClientFilterProps) {
  const options = [
    ...(allLabel ? [{ value: "all", label: allLabel }] : []),
    ...clients.map((c) => ({ value: String(c.id), label: c.name })),
  ]
  if (clients.length <= MAX_CLIENT_CHIPS) {
    return <FilterChips label="Cliente" options={options} value={value} onChange={onChange} />
  }
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label="Cliente" className="w-full sm:w-72">
        <SelectValue placeholder="Escolha o cliente" />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** `month` is YYYY-MM */
export function MonthNav({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  return (
    <div className="inline-flex items-center gap-1">
      <Button type="button" variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => onChange(addMonth(month, -1))}>
        <ChevronLeft className="size-5" />
      </Button>
      <strong aria-live="polite" className="min-w-36 text-center">{monthLabel(month)}</strong>
      <Button type="button" variant="ghost" size="icon" aria-label="Próximo mês" onClick={() => onChange(addMonth(month, 1))}>
        <ChevronRight className="size-5" />
      </Button>
    </div>
  )
}

export function SearchInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative w-full sm:w-72">
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className="rounded-full pl-11" />
    </div>
  )
}
