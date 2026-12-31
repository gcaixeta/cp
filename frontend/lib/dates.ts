import { addDays, format, parse } from "date-fns"
import { ptBR } from "date-fns/locale"

// Dates travel as YYYY-MM-DD and are always read as local time

export const toDate = (iso: string) => parse(iso, "yyyy-MM-dd", new Date())
export const toIso = (date: Date) => format(date, "yyyy-MM-dd")
export const todayIso = () => toIso(new Date())
export const addDaysIso = (iso: string, days: number) => toIso(addDays(toDate(iso), days))

/** 31/12/2026 */
export const formatDate = (iso: string) => format(toDate(iso), "dd/MM/yyyy")
/** 31/12 */
export const formatDayMonth = (iso: string) => format(toDate(iso), "dd/MM")
/** seg */
export const formatWeekday = (iso: string) => format(toDate(iso), "EEEEEE", { locale: ptBR })

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
})
/** 31/12, 09:30, always in Brasília time */
export const formatInstant = (instant: string) => dateTimeFormatter.format(new Date(instant))

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** A month as YYYY-MM */
export const currentMonth = () => format(new Date(), "yyyy-MM")
export const monthOf = (iso: string) => iso.slice(0, 7)
export const isMonth = (value: string | null): value is string => /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? "")
export const splitMonth = (month: string) => {
  const [year, number] = month.split("-").map(Number)
  return { year, month: number }
}
export const addMonth = (month: string, amount: number) => {
  const { year, month: number } = splitMonth(month)
  return format(new Date(year, number - 1 + amount, 1), "yyyy-MM")
}
export const monthRange = (month: string) => {
  const { year, month: number } = splitMonth(month)
  return { from: `${month}-01`, to: toIso(new Date(year, number, 0)) }
}
/** Dezembro */
export const monthName = (month: string) => capitalize(format(toDate(`${month}-01`), "MMMM", { locale: ptBR }))
/** Dezembro 2026 */
export const monthLabel = (month: string) => `${monthName(month)} ${splitMonth(month).year}`
