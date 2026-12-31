import { toast } from "sonner"

export async function copyText(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast(message)
  } catch {
    // Without permission (or without HTTPS), show the text so it can be copied by hand
    toast("Não foi possível copiar. Selecione o texto:", { description: text, duration: 15000 })
  }
}
