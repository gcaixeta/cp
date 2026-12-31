import type { GroupedPaymentResponse, PaymentResponse } from "@/lib/api"
import { formatDate, todayIso } from "@/lib/dates"

export type PaymentState = "PENDING" | "TODAY" | "OVERDUE" | "PAID" | "PAID_LATE" | "CANCELED" | "RENEGOTIATED"

export const isOpen = (p: PaymentResponse) => p.paymentStatus === "PENDING" || p.paymentStatus === "OVERDUE"
export const isPaid = (p: PaymentResponse) => p.paymentStatus === "PAID" || p.paymentStatus === "PAID_LATE"

/** The daily job may not have marked a late installment yet, so open ones go by the date */
export function getPaymentState(payment: PaymentResponse): PaymentState {
  if (!isOpen(payment)) return payment.paymentStatus
  const today = todayIso()
  if (payment.effectiveDueDate < today) return "OVERDUE"
  return payment.effectiveDueDate === today ? "TODAY" : "PENDING"
}

/** What is owed today when open, what was paid when paid */
export function getCurrentValue(payment: PaymentResponse): number {
  if (isOpen(payment)) return payment.amountDue ?? payment.originalValue
  return isPaid(payment) ? payment.overdueValue ?? payment.originalValue : payment.originalValue
}

/** Late fee and interest included in the current value */
export const getSurcharge = (payment: PaymentResponse) =>
  Math.max(0, Math.round((getCurrentValue(payment) - payment.originalValue) * 100) / 100)

export const sumValues = (payments: PaymentResponse[]) => payments.reduce((sum, p) => sum + getCurrentValue(p), 0)

export function flattenGroups(groups: GroupedPaymentResponse[]): PaymentResponse[] {
  const byId = new Map<number, PaymentResponse>()
  for (const { mainPayment, overduePayments } of groups) {
    for (const payment of [mainPayment, ...overduePayments]) byId.set(payment.id, payment)
  }
  return [...byId.values()].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.payerName.localeCompare(b.payerName))
}

export const installmentLabel = (p: PaymentResponse) =>
  p.terminationFee ? "multa de rescisão" : `parcela ${p.installmentNumber} de ${p.totalInstallments}`

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** Facts about the dates that the due date alone does not tell */
export function getDateNotes(payment: PaymentResponse): string[] {
  const notes: string[] = []
  if (isOpen(payment) && payment.effectiveDueDate !== payment.dueDate) {
    notes.push(`pode pagar até ${formatDate(payment.effectiveDueDate)}, dia útil`)
  }
  if (payment.agreement) {
    notes.push(`${payment.paymentStatus === "RENEGOTIATED" ? "trocada pelo acordo" : "acordo"} de ${formatDate(payment.agreement.date)}`)
  }
  if (payment.termination) notes.push(`contrato cancelado em ${formatDate(payment.termination.date)}`)
  return notes
}
