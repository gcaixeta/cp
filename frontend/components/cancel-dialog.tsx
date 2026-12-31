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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { getServerErrorMessage } from "@/lib/api"

const formSchema = z.object({
  reason: z.string().max(400, "Motivo deve ter no máximo 400 caracteres"),
})

type FormValues = z.infer<typeof formSchema>

interface CancelDialogProps {
  trigger: ReactNode
  title: string
  description: string
  onConfirm: (reason?: string) => Promise<void>
  onSuccess: () => void
}

/** Cancels an installment or a contract, keeping the history */
export function CancelDialog({ trigger, title, description, onConfirm, onSuccess }: CancelDialogProps) {
  const [open, setOpen] = useState(false)
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { reason: "" } })
  const isSubmitting = form.formState.isSubmitting

  const handleOpenChange = (next: boolean) => {
    if (next) form.reset({ reason: "" })
    setOpen(next)
  }

  const onSubmit = async (values: FormValues) => {
    try {
      await onConfirm(values.reason.trim() || undefined)
      setOpen(false)
      onSuccess()
    } catch (error) {
      console.error("Failed to cancel:", error)
      form.setError("reason", { message: getServerErrorMessage(error, "Erro ao cancelar. Por favor, tente novamente.") })
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Motivo (opcional)</FormLabel>
                  <FormControl>
                    <Input placeholder="Ex.: desistência" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>
                Voltar
              </Button>
              <Button type="submit" variant="destructive" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {title}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
