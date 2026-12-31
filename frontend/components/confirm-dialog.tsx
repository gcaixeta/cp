"use client"

import { useState, type ReactNode } from "react"
import { Loader2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { getServerErrorMessage } from "@/lib/api"

interface ConfirmDialogProps {
  trigger: ReactNode
  title: string
  description: ReactNode
  confirmLabel: string
  destructive?: boolean
  onConfirm: () => Promise<void>
}

/** Stays open while the action runs, and shows the reason when it fails */
export function ConfirmDialog({ trigger, title, description, confirmLabel, destructive, onConfirm }: ConfirmDialogProps) {
  const [open, setOpen] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setRunning(true)
    setError(null)
    try {
      await onConfirm()
      setOpen(false)
    } catch (e) {
      console.error(`Failed: ${title}`, e)
      setError(getServerErrorMessage(e, "Não deu certo. Tente de novo."))
    } finally {
      setRunning(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { setError(null); setOpen(next) }}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="font-semibold text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={running}>Voltar</AlertDialogCancel>
          <Button variant={destructive ? "destructive" : "default"} disabled={running} onClick={confirm}>
            {running && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
