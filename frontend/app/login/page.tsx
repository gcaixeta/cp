"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2 } from "lucide-react"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { login, setAuthTokenWithExpiry } from "@/lib/auth"

const formSchema = z.object({
  email: z.string().trim().email("E-mail inválido"),
  password: z.string().min(1, "Informe a senha"),
})
type FormValues = z.infer<typeof formSchema>

export default function LoginPage() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { email: "", password: "" } })
  const loading = form.formState.isSubmitting

  const onSubmit = async ({ email, password }: FormValues) => {
    setError(null)
    try {
      const response = await login(email, password)
      setAuthTokenWithExpiry(response.token, response.expiresIn)
      router.push("/")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível entrar. Tente de novo.")
    }
  }

  return (
    <main className="grid min-h-dvh max-lg:grid-rows-[auto_1fr] lg:grid-cols-2">
      <div className="grid place-content-center justify-items-center gap-3 bg-primary px-6 py-10 text-center text-primary-foreground">
        <Logo className="size-24 lg:size-52" />
        <p className="text-2xl font-bold text-gold lg:text-4xl">Carolina Peres</p>
        <p className="font-semibold lg:text-xl">Assessoria e Cobrança</p>
      </div>
      <div className="grid justify-items-center bg-card px-6 py-10 lg:place-items-center">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex w-full max-w-[380px] flex-col gap-5">
            <h1 className="text-[34px] leading-tight font-bold tracking-tight">Entrar</h1>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>E-mail</FormLabel>
                  <FormControl><Input type="email" autoComplete="username" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Senha</FormLabel>
                  <FormControl><Input type="password" autoComplete="current-password" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {error && <p role="alert" className="font-semibold text-destructive">{error}</p>}
            <Button type="submit" size="lg" disabled={loading}>
              {loading && <Loader2 className="animate-spin" />}
              Entrar
            </Button>
            <p className="text-sm text-muted-foreground">
              É cliente da CP? <Link href="/cliente/entrar" className="font-bold text-primary underline underline-offset-4">Entre na área do cliente</Link>
            </p>
          </form>
        </Form>
      </div>
    </main>
  )
}
