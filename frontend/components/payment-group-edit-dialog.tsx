"use client"

import { useState, type ReactNode } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { toast } from "sonner"
import { getServerErrorMessage, updatePaymentGroup, type PaymentGroupListItem } from "@/lib/api"
import { formatPhone } from "@/lib/format"

const formSchema = z.object({
  payerName: z.string().trim().min(3, "Nome deve ter no mínimo 3 caracteres").max(100, "Nome deve ter no máximo 100 caracteres"),
  payerPhone: z.string(),
  observation: z.string().max(400, "Observação deve ter no máximo 400 caracteres"),
})

type FormValues = z.infer<typeof formSchema>

interface PaymentGroupEditDialogProps {
  group: PaymentGroupListItem
  trigger?: ReactNode
  onSuccess: () => void
}

export function PaymentGroupEditDialog({ group, trigger, onSuccess }: PaymentGroupEditDialogProps) {
  const [open, setOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { payerName: "", payerPhone: "", observation: "" },
  })

  const handleOpenChange = (next: boolean) => {
    if (next) {
      form.reset({
        payerName: group.payerName ?? "",
        payerPhone: formatPhone(group.payerPhone ?? ""),
        observation: group.observation ?? "",
      })
    }
    setOpen(next)
  }

  const onSubmit = async (values: FormValues) => {
    setIsSubmitting(true)
    try {
      await updatePaymentGroup(group.id, {
        payerName: values.payerName,
        payerPhone: values.payerPhone.replace(/\D/g, ""),
        observation: values.observation,
      })
      setOpen(false)
      toast("Contrato atualizado")
      onSuccess()
    } catch (error) {
      console.error("Failed to update payment group:", error)
      toast.error(getServerErrorMessage(error, "Não foi possível salvar. Tente de novo."))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? <Button variant="outline">Editar</Button>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar contrato</DialogTitle>
          <DialogDescription>
            Corrija os dados do pagador. O nome é atualizado em todas as parcelas do contrato.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="payerName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome do pagador</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="payerPhone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Telefone do pagador (opcional)</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="(00) 00000-0000"
                      {...field}
                      onChange={(e) => field.onChange(formatPhone(e.target.value))}
                      maxLength={15}
                    />
                  </FormControl>
                  <FormDescription>
                    Usado para registrar os contatos por WhatsApp a partir de agora.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="observation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observação (opcional)</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>
                Voltar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="animate-spin" />}
                {isSubmitting ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
