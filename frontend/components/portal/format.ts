import type { PortalPayment } from "@/lib/api";

const ZONE = "America/Sao_Paulo";
const MONTHS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** Today in Brazil, as "YYYY-MM-DD" */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date());

export const currentMonth = () => today().slice(0, 7);

/** "2027-01" plus 1 is "2027-02" */
export function addMonths(month: string, amount: number): string {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, m - 1 + amount, 1));
  return date.toISOString().slice(0, 7);
}

export const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1];

/** "2027-01-14" as "14/01" */
export const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** "2027-01-14" as "14/01/2027" */
export const fullDate = (date: string) => `${dayMonth(date)}/${date.slice(0, 4)}`;

const contactDay = new Intl.DateTimeFormat("pt-BR", { timeZone: ZONE, day: "2-digit", month: "2-digit" });
const contactYear = new Intl.DateTimeFormat("pt-BR", { timeZone: ZONE, year: "numeric" });
const contactTime = new Intl.DateTimeFormat("pt-BR", { timeZone: ZONE, hour: "2-digit", minute: "2-digit" });

export function contactMoment(instant: string) {
  const date = new Date(instant);
  const year = contactYear.format(date);
  const day = contactDay.format(date);
  return {
    day: year === today().slice(0, 4) ? day : `${day}/${year}`,
    time: contactTime.format(date),
  };
}

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export const installmentLabel = (p: PortalPayment) =>
  p.terminationFee ? "Multa de rescisão" : `${p.installmentNumber} de ${p.totalInstallments}`;

export const isOpen = (p: PortalPayment) => p.status === "PENDING" || p.status === "OVERDUE";
export const isPaid = (p: PortalPayment) => p.status === "PAID" || p.status === "PAID_LATE";

export const isDueToday = (p: PortalPayment) =>
  p.status === "PENDING" && (p.dueDate === today() || p.effectiveDueDate === today());

/** Last day without late fee, when it is not the due date itself and still matters */
export const graceDate = (p: PortalPayment) =>
  p.status === "PENDING" && p.effectiveDueDate !== p.dueDate ? p.effectiveDueDate : null;

export function dueText(p: PortalPayment, format: (date: string) => string = dayMonth): string {
  if (p.dueDate === today() && isOpen(p)) return `vence hoje, ${format(p.dueDate)}`;
  return `${p.dueDate < today() ? "venceu" : "vence"} em ${format(p.dueDate)}`;
}
