"use client"

import { useForm, useWatch } from "react-hook-form"
import { useRouter } from "next/navigation"
import { zodResolver } from "@hookform/resolvers/zod"
import { addMonths } from "date-fns"
import * as z from "zod"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { DateField } from "@/components/date-field"
import { ClientFilter } from "@/components/filters"
import { LoadError, Page, PageHeader } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { createPaymentGroup, fetchClients, getServerErrorMessage } from "@/lib/api"
import { formatDate, toDate, toIso } from "@/lib/dates"
import {
  formatDisplayCurrency, formatDocument, formatInputCurrency, formatInputPercentage, formatPhone,
  parseInputCurrency, parseInputPercentage, toInputPercentage,
} from "@/lib/format"
import { plural } from "@/lib/payments"
import { useLoad } from "@/lib/use-load"

const MAX_INSTALLMENTS = 360

const formSchema = z.object({
  clientId: z.string().min(1, "Escolha o cliente"),
  payerName: z.string().trim().min(3, "Use no mínimo 3 letras").max(100, "Use no máximo 100 letras"),
  payerDocument: z.string().refine((v) => [11, 14].includes(v.replace(/\D/g, "").length), "CPF ou CNPJ incompleto"),
  payerPhone: z.string(),
  monthlyValue: z.string().refine((v) => parseInputCurrency(v) > 0, "Informe o valor"),
  totalInstallments: z.string().refine((v) => Number(v) >= 1 && Number(v) <= MAX_INSTALLMENTS, `De 1 a ${MAX_INSTALLMENTS}`),
  firstInstallmentDueDate: z.string().min(1, "Escolha a data"),
  lateFeeRate: z.string(),
  monthlyInterestRate: z.string(),
  observation: z.string().max(400, "Use no máximo 400 letras"),
  generateBoletos: z.boolean(),
})
type FormValues = z.infer<typeof formSchema>

export default function NewContractPage() {
  const router = useRouter()
  const { data: clients, failed, reload } = useLoad("clients", fetchClients)
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      clientId: "", payerName: "", payerDocument: "", payerPhone: "", monthlyValue: "", totalInstallments: "",
      firstInstallmentDueDate: "", lateFeeRate: "", monthlyInterestRate: "", observation: "", generateBoletos: false,
    },
  })
  const { control } = form
  const saving = form.formState.isSubmitting

  const handleClientChange = (clientId: string) => {
    const client = clients?.find((c) => String(c.id) === clientId)
    form.setValue("clientId", clientId, { shouldValidate: true })
    form.setValue("lateFeeRate", toInputPercentage(client?.lateFeeRate ?? null))
    form.setValue("monthlyInterestRate", toInputPercentage(client?.monthlyInterestRate ?? null))
  }

  const onSubmit = async (values: FormValues) => {
    try {
      await createPaymentGroup({
        clientId: Number(values.clientId),
        payerName: values.payerName,
        payerDocument: values.payerDocument.replace(/\D/g, ""),
        payerPhone: values.payerPhone.replace(/\D/g, "") || undefined,
        monthlyValue: parseInputCurrency(values.monthlyValue),
        totalInstallments: Number(values.totalInstallments),
        lateFeeRate: parseInputPercentage(values.lateFeeRate),
        monthlyInterestRate: parseInputPercentage(values.monthlyInterestRate),
        firstInstallmentDueDate: values.firstInstallmentDueDate,
        observation: values.observation.trim() || undefined,
        generateBoletos: values.generateBoletos,
      })
      toast(`Contrato de ${values.payerName} criado`)
      router.push("/payment-groups")
    } catch (error) {
      console.error("Failed to create contract:", error)
      toast.error(getServerErrorMessage(error, "Não foi possível criar o contrato. Tente de novo."))
    }
  }

  const text = (name: "payerName" | "payerDocument" | "payerPhone" | "monthlyValue" | "totalInstallments" | "lateFeeRate" | "monthlyInterestRate" | "observation", label: string, options: { placeholder?: string; format?: (value: string) => string; maxLength?: number; description?: string } = {}) => (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              inputMode={options.format ? "numeric" : undefined}
              placeholder={options.placeholder}
              maxLength={options.maxLength}
              {...field}
              onChange={(e) => field.onChange(options.format ? options.format(e.target.value) : e.target.value)}
            />
          </FormControl>
          {options.description && <FormDescription>{options.description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )

  return (
    <Page>
      <PageHeader title="Novo contrato" back={{ href: "/payment-groups", label: "Contratos" }} />
      {failed && <LoadError onRetry={reload}>Não foi possível carregar os clientes.</LoadError>}
      <Form {...form}>
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4 rounded-3xl bg-card p-5 sm:p-6">
            <h2 className="text-xl font-bold">De quem é a cobrança</h2>
            <FormField
              control={control}
              name="clientId"
              render={({ field }) => (
                <FormItem>
                  {clients ? <ClientFilter clients={clients} value={field.value} onChange={handleClientChange} /> : !failed && <p className="text-muted-foreground">Carregando...</p>}
                  <FormMessage />
                </FormItem>
              )}
            />

            <h2 className="mt-2 text-xl font-bold">Quem paga</h2>
            {text("payerName", "Nome do pagador")}
            <div className="grid items-start gap-4 sm:grid-cols-2">
              {text("payerDocument", "CPF ou CNPJ", { placeholder: "000.000.000-00", format: formatDocument, maxLength: 18 })}
              {text("payerPhone", "Telefone (opcional)", { placeholder: "(00) 00000-0000", format: formatPhone, maxLength: 15 })}
            </div>

            <h2 className="mt-2 text-xl font-bold">Parcelas</h2>
            <div className="grid items-start gap-4 sm:grid-cols-3">
              {text("monthlyValue", "Valor mensal (R$)", { placeholder: "0,00", format: (v) => formatInputCurrency(v || "0") })}
              {text("totalInstallments", "Nº de parcelas", { placeholder: "12", format: (v) => v.replace(/\D/g, "").slice(0, 3) })}
              <DateField control={control} name="firstInstallmentDueDate" label="1º vencimento" placeholder="Escolha" />
            </div>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              {text("lateFeeRate", "Multa por atraso (%)", { placeholder: "0,00", format: formatInputPercentage })}
              {text("monthlyInterestRate", "Juros ao mês (%)", { placeholder: "0,00", format: formatInputPercentage })}
            </div>
            <p className="text-sm text-muted-foreground">Vêm do cadastro do cliente, e você pode mudar.</p>
            {text("observation", "Observação (opcional)")}

            <FormField
              control={control}
              name="generateBoletos"
              render={({ field }) => (
                <FormItem className="flex items-start gap-3 rounded-lg bg-muted p-4">
                  <FormControl><Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} /></FormControl>
                  <div>
                    <FormLabel className="font-bold">Gerar boletos automaticamente</FormLabel>
                    <FormDescription>
                      Só pelo Banco Inter configurado no sistema. Para clientes de outros bancos, deixe desmarcado.
                    </FormDescription>
                  </div>
                </FormItem>
              )}
            />
            <Button type="submit" size="lg" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              Criar contrato
            </Button>
          </form>
          <ContractPreview form={form} clientNames={new Map(clients?.map((c) => [String(c.id), c.name]))} />
        </div>
      </Form>
    </Page>
  )
}

function ContractPreview({ form, clientNames }: { form: ReturnType<typeof useForm<FormValues>>; clientNames: Map<string, string> }) {
  const values = useWatch({ control: form.control })
  const value = parseInputCurrency(values.monthlyValue ?? "")
  const count = Math.min(Number(values.totalInstallments) || 0, MAX_INSTALLMENTS)
  const first = values.firstInstallmentDueDate
  const complete = value > 0 && count > 0 && first

  return (
    <section aria-label="Como vai ficar" className="rounded-3xl bg-primary p-5 text-primary-foreground sm:p-6">
      <h2 className="text-xl font-bold">Como vai ficar</h2>
      <p className="mt-4 font-bold">{values.payerName || "Nome do pagador"}</p>
      <p className="text-[#CFD3EC]">{clientNames.get(values.clientId ?? "") ?? "Cliente"}</p>
      {complete ? (
        <>
          <p className="mt-2 mb-4 flex flex-wrap items-baseline gap-x-3">
            <strong className="text-[34px] tracking-tight">{formatDisplayCurrency(value * count)}</strong>
            em {plural(count, "parcela", "parcelas")}
          </p>
          <ol className="max-h-[620px] overflow-y-auto">
            {Array.from({ length: count }, (_, i) => (
              <li key={i} className="grid grid-cols-[36px_1fr_auto] gap-2.5 border-t border-dashed border-white/35 py-2.5">
                <b className="text-gold">{i + 1}</b>
                {formatDate(toIso(addMonths(toDate(first), i)))}
                <b>{formatDisplayCurrency(value)}</b>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-[#CFD3EC]">Vencimento em fim de semana ou feriado pode ser pago até o próximo dia útil, sem multa.</p>
        </>
      ) : (
        <p className="mt-4 text-[#CFD3EC]">Preencha o valor, o número de parcelas e o primeiro vencimento para ver as datas.</p>
      )}
    </section>
  )
}
