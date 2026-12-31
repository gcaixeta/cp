"use client"

import { useState, useEffect } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { format, parse } from "date-fns"
import { Loader2, PencilIcon, ChevronDownIcon } from "lucide-react"
import * as z from "zod"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Badge } from "@/components/ui/badge"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { CancelDialog } from "@/components/cancel-dialog"
import { cancelPayment, getServerErrorMessage, reopenPayment, revertPaymentToPending, updatePayment, type PaymentResponse } from "@/lib/api"
import { cn } from "@/lib/utils"
import { formatInputCurrency, formatDisplayPhone, formatDisplayCurrency, formatDisplayPercentage } from "@/lib/format"

interface PaymentDetailsDialogProps {
  payment: PaymentResponse
  onSuccess: () => void
}

const describeDifference = (balance: number, total: number) => {
  const cents = Math.round((total - balance) * 100)
  if (cents === 0) return ""
  return ` (${cents > 0 ? "acréscimo" : "desconto"} de ${formatDisplayCurrency(Math.abs(cents) / 100)})`
}

const formSchema = z.object({
  originalValue: z.string().min(1, "Valor é obrigatório"),
  dueDate: z.date(),
  paymentDate: z.date().optional().nullable(),
  expectedPaymentDate: z.date().optional().nullable(),
  observation: z.string().optional(),
})

export function PaymentDetailsDialog({ payment, onSuccess }: PaymentDetailsDialogProps) {
  const [open, setOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isReverting, setIsReverting] = useState(false)
  const [dueDatePickerOpen, setDueDatePickerOpen] = useState(false)
  const [expectedDatePickerOpen, setExpectedDatePickerOpen] = useState(false)
  const [paymentDatePickerOpen, setPaymentDatePickerOpen] = useState(false)

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      originalValue: "",
      observation: "",
    },
  })

  // Load payment data when dialog opens
  useEffect(() => {
    if (open) {
      const formattedValue = payment.originalValue.toLocaleString("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })

      // Parse dates as local time
      const [dyear, dmonth, dday] = payment.dueDate.split('-')
      const dueDate = new Date(parseInt(dyear), parseInt(dmonth) - 1, parseInt(dday))

      let paymentDate = null
      if (payment.paymentDate) {
        const [pyear, pmonth, pday] = payment.paymentDate.split('-')
        paymentDate = new Date(parseInt(pyear), parseInt(pmonth) - 1, parseInt(pday))
      }

      form.reset({
        originalValue: formattedValue,
        dueDate,
        paymentDate,
        expectedPaymentDate: payment.expectedPaymentDate ? parse(payment.expectedPaymentDate, "yyyy-MM-dd", new Date()) : null,
        observation: payment.observation || "",
      })
    }
  }, [open, payment, form])

  const getStatusBadge = (status: string) => {
    const badges = {
      PAID: <Badge variant="default" className="bg-green-500">Pago</Badge>,
      PAID_LATE: <Badge variant="default" className="bg-yellow-500">Pago com Atraso</Badge>,
      OVERDUE: <Badge variant="destructive">Atrasado</Badge>,
      PENDING: <Badge variant="secondary">Pendente</Badge>,
      CANCELED: <Badge variant="outline">Cancelado</Badge>,
      RENEGOTIATED: <Badge variant="outline">Renegociado</Badge>,
    }
    return badges[status as keyof typeof badges] || null
  }

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    setIsSubmitting(true)

    try {
      // Parse currency value (1.234,56 -> 1234.56)
      const originalValue = parseFloat(
        values.originalValue.replace(/\./g, "").replace(",", ".")
      )

      // Format dates to ISO (YYYY-MM-DD)
      const dueDate = format(values.dueDate, "yyyy-MM-dd")
      const paymentDate = values.paymentDate
        ? format(values.paymentDate, "yyyy-MM-dd")
        : undefined

      await updatePayment(payment.id, {
        originalValue,
        dueDate,
        paymentDate,
        observation: values.observation || undefined,
        expectedPaymentDate: values.expectedPaymentDate ? format(values.expectedPaymentDate, "yyyy-MM-dd") : undefined,
        clearExpectedPaymentDate: !values.expectedPaymentDate,
      })

      // Success - close dialog and refresh
      setOpen(false)
      onSuccess()
    } catch (error) {
      console.error("Failed to update payment:", error)
      alert("Erro ao atualizar pagamento. Por favor, tente novamente.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const isOpen = payment.paymentStatus === "PENDING" || payment.paymentStatus === "OVERDUE"
  const isClosed = payment.paymentStatus === "CANCELED" || payment.paymentStatus === "RENEGOTIATED"
  const undoesTermination = payment.paymentStatus === "CANCELED" && payment.termination !== null && !payment.terminationFee

  const handleChanged = () => {
    setOpen(false)
    onSuccess()
  }

  const handleReopen = async () => {
    setIsReverting(true)
    try {
      await reopenPayment(payment.id)
      handleChanged()
    } catch (error) {
      console.error("Failed to reopen payment:", error)
      alert(getServerErrorMessage(error, "Erro ao reabrir a parcela. Por favor, tente novamente."))
    } finally {
      setIsReverting(false)
    }
  }

  const handleRevertToPending = async () => {
    setIsReverting(true)
    try {
      await revertPaymentToPending(payment.id)
      setOpen(false)
      onSuccess()
    } catch (error) {
      console.error("Failed to revert payment:", error)
      alert("Erro ao desfazer pagamento. Por favor, tente novamente.")
    } finally {
      setIsReverting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
          <PencilIcon className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="min-w-3xl max-w-3xl">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div>
              <DialogTitle>Detalhes do Pagamento</DialogTitle>
              <DialogDescription>
                Visualize e gerencie as informações deste lançamento
              </DialogDescription>
            </div>
            {getStatusBadge(payment.paymentStatus)}
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 py-4">
            {/* Reference Data */}
            <div className="space-y-4">
              <h3 className="text-lg font-medium">Dados de Referência</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <FormLabel className="text-muted-foreground">Pagador</FormLabel>
                  <p className="text-sm font-medium truncate">{payment.payerName}</p>
                </div>

                <div className="space-y-1">
                  <FormLabel className="text-muted-foreground">Telefone</FormLabel>
                  <p className="text-sm font-medium">{formatDisplayPhone(payment.payerPhone)}</p>
                </div>

                <div className="space-y-1">
                  <FormLabel className="text-muted-foreground">Parcela</FormLabel>
                  <p className="text-sm font-medium">{payment.terminationFee ? "Multa de rescisão" : `${payment.installmentNumber} / ${payment.totalInstallments}`}</p>
                </div>

                <div className="space-y-1">
                  <FormLabel className="text-muted-foreground">Total com Juros</FormLabel>
                  <p className="text-sm font-medium">
                    {payment.overdueValue ? formatDisplayCurrency(payment.overdueValue) : "---"}
                  </p>
                </div>
              </div>
            </div>

            {isClosed && (
              <p className="rounded-md border bg-muted/50 p-3 text-sm">
                {payment.paymentStatus === "RENEGOTIATED" ? "Renegociada" : "Cancelada"}
                {payment.closedAt && ` em ${format(parse(payment.closedAt, "yyyy-MM-dd", new Date()), "dd/MM/yyyy")}`}
                {payment.closedReason && `: ${payment.closedReason}`}
              </p>
            )}

            {payment.agreement && (
              <p className="rounded-md border bg-muted/50 p-3 text-sm">
                Acordo de {format(parse(payment.agreement.date, "yyyy-MM-dd", new Date()), "dd/MM/yyyy")}:
                {" "}saldo de {formatDisplayCurrency(payment.agreement.balanceValue)}, total acordado de
                {" "}{formatDisplayCurrency(payment.agreement.totalValue)}
                {describeDifference(payment.agreement.balanceValue, payment.agreement.totalValue)}.
              </p>
            )}

            {payment.termination && (
              <p className="rounded-md border bg-muted/50 p-3 text-sm">
                Contrato cancelado em {format(parse(payment.termination.date, "yyyy-MM-dd", new Date()), "dd/MM/yyyy")}:
                {" "}multa de rescisão de {formatDisplayPercentage(payment.termination.feeRate)} sobre
                {" "}{formatDisplayCurrency(payment.termination.baseValue)} a vencer, no valor de
                {" "}{formatDisplayCurrency(payment.termination.feeValue)}.
              </p>
            )}

            {/* Editable Fields */}
            <fieldset disabled={isClosed} className="space-y-6">
            <div className="space-y-4">
              <h3 className="text-lg font-medium">Editar Pagamento</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="originalValue"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Valor Original</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-muted-foreground">R$</span>
                          <Input
                            placeholder="0,00"
                            className="pl-10"
                            {...field}
                            onChange={(e) => field.onChange(formatInputCurrency(e.target.value))}
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="dueDate"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>Data de Vencimento</FormLabel>
                      <Popover open={dueDatePickerOpen} onOpenChange={setDueDatePickerOpen}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button variant="outline" className={cn("w-full justify-between font-normal", !field.value && "text-muted-foreground")}>
                              {field.value ? format(field.value, "dd/MM/yyyy") : <span>Selecionar Data</span>}
                              <ChevronDownIcon className="h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={field.value}
                            captionLayout="dropdown"
                            onSelect={(date) => { field.onChange(date); setDueDatePickerOpen(false); }}
                            fromYear={2020}
                            toYear={2030}
                          />
                        </PopoverContent>
                      </Popover>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="paymentDate"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>Data de Recebimento</FormLabel>
                      <Popover open={paymentDatePickerOpen} onOpenChange={setPaymentDatePickerOpen}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button variant="outline" className={cn("w-full justify-between font-normal", !field.value && "text-muted-foreground")}>
                              {field.value ? format(field.value, "dd/MM/yyyy") : <span>Aguardando pagamento</span>}
                              <ChevronDownIcon className="h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={field.value || undefined}
                            captionLayout="dropdown"
                            onSelect={(date) => { field.onChange(date); setPaymentDatePickerOpen(false); }}
                            fromYear={2020}
                            toYear={2030}
                          />
                        </PopoverContent>
                      </Popover>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="expectedPaymentDate"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>Previsão de Pagamento</FormLabel>
                      <Popover open={expectedDatePickerOpen} onOpenChange={setExpectedDatePickerOpen}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button variant="outline" className={cn("w-full justify-between font-normal", !field.value && "text-muted-foreground")}>
                              {field.value ? format(field.value, "dd/MM/yyyy") : <span>Sem previsão</span>}
                              <ChevronDownIcon className="h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={field.value || undefined}
                            captionLayout="dropdown"
                            onSelect={(date) => { field.onChange(date); setExpectedDatePickerOpen(false); }}
                            fromYear={2020}
                            toYear={2030}
                          />
                        </PopoverContent>
                      </Popover>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Observation */}
            <FormField
              control={form.control}
              name="observation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observações</FormLabel>
                  <FormControl>
                    <Input placeholder="Observações sobre este pagamento..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            </fieldset>
          </form>
        </Form>

        <DialogFooter className="flex justify-between sm:justify-between">
          <div className="flex gap-2">
            {isOpen && (
                <CancelDialog
                  trigger={<Button type="button" variant="outline" className="text-destructive">Cancelar parcela</Button>}
                  title="Cancelar parcela"
                  description="A parcela deixa de ser cobrada e continua no histórico. Se houver boleto emitido pelo sistema, ele é cancelado no banco."
                  onConfirm={async (reason) => { await cancelPayment(payment.id, reason) }}
                  onSuccess={handleChanged}
                />
            )}
            {isClosed && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="outline" disabled={isReverting}>
                    {isReverting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {payment.paymentStatus === "RENEGOTIATED" ? "Desfazer acordo" : undoesTermination ? "Desfazer cancelamento" : "Reabrir parcela"}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{payment.paymentStatus === "RENEGOTIATED" ? "Desfazer acordo?" : undoesTermination ? "Desfazer cancelamento?" : "Reabrir parcela?"}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {payment.paymentStatus === "RENEGOTIATED"
                        ? "O acordo inteiro é desfeito: as parcelas criadas por ele são excluídas, e todas as que ele substituiu voltam a ser cobradas."
                        : undoesTermination
                          ? "O cancelamento do contrato é desfeito: a multa de rescisão é excluída, e todas as parcelas canceladas com ela voltam a ser cobradas."
                          : "A parcela volta a ser cobrada."}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Voltar</AlertDialogCancel>
                    <AlertDialogAction onClick={handleReopen}>Confirmar</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            {(payment.paymentStatus === "PAID" || payment.paymentStatus === "PAID_LATE") && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="destructive" disabled={isSubmitting || isReverting}>
                    {isReverting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Desfazer Pagamento
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Desfazer pagamento?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta ação irá remover a data de recebimento e reverter o status do pagamento.
                      Tem certeza que deseja continuar?
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={handleRevertToPending}>
                      Confirmar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isSubmitting}
            >
              Fechar
            </Button>
            <Button
              type="submit"
              onClick={form.handleSubmit(onSubmit)}
              disabled={isSubmitting || isClosed}
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isSubmitting ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
