"use client"

import { useForm, type Control, type FieldPath } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { toast } from "sonner"
import { DateField } from "@/components/date-field"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { getServerErrorMessage, type Client, type createClient } from "@/lib/api"
import { formatDocument, formatInputPercentage, formatPhone, parseInputPercentage, toInputPercentage } from "@/lib/format"

const formSchema = z.object({
  clientName: z.string().trim().min(3, "Use no mínimo 3 letras").max(100, "Use no máximo 100 letras"),
  document: z.string().refine((v) => [11, 14].includes(v.replace(/\D/g, "").length), "CPF ou CNPJ incompleto"),
  phone: z.string(),
  address: z.string().trim().min(5, "Informe o endereço"),
  bank: z.string(),
  lateFeeRate: z.string(),
  monthlyInterestRate: z.string(),
  contractEndDate: z.string(),
})
type FormValues = z.infer<typeof formSchema>
type ClientInput = Parameters<typeof createClient>[0]

interface ClientFormProps {
  id: string
  client?: Client
  onSave: (data: ClientInput) => Promise<void>
  onSavingChange?: (saving: boolean) => void
}

/** The submit button lives outside, linked by `id` */
export function ClientForm({ id, client, onSave, onSavingChange }: ClientFormProps) {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      clientName: client?.name ?? "",
      document: formatDocument(client?.document ?? ""),
      phone: formatPhone(client?.phone ?? ""),
      address: client?.address ?? "",
      bank: client?.bank ?? "",
      lateFeeRate: toInputPercentage(client?.lateFeeRate ?? null),
      monthlyInterestRate: toInputPercentage(client?.monthlyInterestRate ?? null),
      contractEndDate: client?.contractEndDate ?? "",
    },
  })

  const onSubmit = async (values: FormValues) => {
    onSavingChange?.(true)
    try {
      await onSave({
        clientName: values.clientName,
        document: values.document.replace(/\D/g, ""),
        phone: values.phone.replace(/\D/g, "") || undefined,
        address: values.address,
        bank: values.bank.trim() || undefined,
        lateFeeRate: parseInputPercentage(values.lateFeeRate),
        monthlyInterestRate: parseInputPercentage(values.monthlyInterestRate),
        contractEndDate: values.contractEndDate || undefined,
      })
    } catch (error) {
      console.error("Failed to save client:", error)
      toast.error(getServerErrorMessage(error, "Não foi possível salvar. Tente de novo."))
    } finally {
      onSavingChange?.(false)
    }
  }

  const { control } = form
  return (
    <Form {...form}>
      <form id={id} onSubmit={form.handleSubmit(onSubmit)} className="grid items-start gap-4 sm:grid-cols-6">
        <TextField control={control} name="clientName" label="Nome do cliente" className="sm:col-span-6" />
        <TextField control={control} name="document" label="CPF ou CNPJ" placeholder="000.000.000-00" format={formatDocument} maxLength={18} className="sm:col-span-3" />
        <TextField control={control} name="phone" label="Telefone (opcional)" placeholder="(00) 00000-0000" format={formatPhone} maxLength={15} className="sm:col-span-3" />
        <TextField control={control} name="address" label="Endereço" className="sm:col-span-6" />
        <TextField control={control} name="bank" label="Banco (opcional)" className="sm:col-span-2" />
        <TextField control={control} name="lateFeeRate" label="Multa (%)" placeholder="0,00" format={formatInputPercentage} className="sm:col-span-2" />
        <TextField control={control} name="monthlyInterestRate" label="Juros ao mês (%)" placeholder="0,00" format={formatInputPercentage} className="sm:col-span-2" />
        <FormDescription className="sm:col-span-6">
          A multa e os juros entram sozinhos nos contratos novos deste cliente. Os contratos que já existem não mudam.
        </FormDescription>
        <div className="sm:col-span-6">
          <DateField
            control={control}
            name="contractEndDate"
            label="Vencimento do contrato com a CP (opcional)"
            description="A tela Hoje avisa a partir do dia 30 do mês anterior."
            clearable
          />
        </div>
      </form>
    </Form>
  )
}

interface TextFieldProps {
  control: Control<FormValues>
  name: FieldPath<FormValues>
  label: string
  placeholder?: string
  maxLength?: number
  className?: string
  format?: (value: string) => string
}

function TextField({ control, name, label, format, className, ...input }: TextFieldProps) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              inputMode={format ? "numeric" : undefined}
              {...input}
              {...field}
              onChange={(e) => field.onChange(format ? format(e.target.value) : e.target.value)}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
