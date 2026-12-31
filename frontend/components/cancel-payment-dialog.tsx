"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { cancelPayment, getServerErrorMessage, type PaymentResponse } from "@/lib/api"

const formSchema = z.object({ reason: z.string().max(400, "Use no máximo 400 letras") })
type FormValues = z.infer<typeof formSchema>

/** Cancels one installment, keeping it in the history */
export function CancelPaymentDialog({ payment, onSuccess }: { payment: PaymentResponse; onSuccess: () => void }) {
  const [open, setOpen] = useState(false)
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { reason: "" } })
  const isSubmitting = form.formState.isSubmitting

  const onSubmit = async (values: FormValues) => {
    try {
      await cancelPayment(payment.id, values.reason.trim() || undefined)
      setOpen(false)
      toast("Parcela cancelada")
      onSuccess()
    } catch (error) {
      console.error("Failed to cancel payment:", error)
      form.setError("root", { message: getServerErrorMessage(error, "Não foi possível cancelar. Tente de novo.") })
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (next) form.reset(); setOpen(next) }}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" className="text-destructive">Cancelar parcela</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar parcela</DialogTitle>
          <DialogDescription>
            A parcela deixa de ser cobrada e continua no histórico. Se houver boleto emitido pelo sistema, ele é cancelado no banco.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Motivo (opcional)</FormLabel>
                  <FormControl><Input {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {form.formState.errors.root && <p role="alert" className="font-semibold text-destructive">{form.formState.errors.root.message}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>Voltar</Button>
              <Button type="submit" variant="destructive" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="animate-spin" />}
                Cancelar parcela
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
