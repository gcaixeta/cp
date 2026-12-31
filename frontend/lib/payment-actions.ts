import { toast } from "sonner"
import { getServerErrorMessage, markPaymentAsPaid, revertPaymentToPending, type PaymentResponse } from "@/lib/api"
import { formatDisplayCurrency } from "@/lib/format"
import { getCurrentValue } from "@/lib/payments"

/** Registers the payment today, with the chance to undo it */
export async function settlePayment(payment: PaymentResponse, onChange: () => void) {
  try {
    await markPaymentAsPaid(payment.id)
    onChange()
    toast(`Baixa registrada: ${payment.payerName}, ${formatDisplayCurrency(getCurrentValue(payment))}`, {
      duration: 8000,
      action: {
        label: "Desfazer",
        onClick: async () => {
          try {
            await revertPaymentToPending(payment.id)
            toast("Baixa desfeita")
          } catch (error) {
            console.error("Failed to undo payment:", error)
            toast.error("Não foi possível desfazer a baixa.")
          }
          onChange()
        },
      },
    })
  } catch (error) {
    console.error("Failed to mark payment as paid:", error)
    toast.error(getServerErrorMessage(error, "Não foi possível dar baixa. Tente de novo."))
  }
}
