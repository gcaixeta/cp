"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { AccessField } from "@/components/portal/access-field";
import { AccessScreen } from "@/components/portal/access-screen";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { ApiError, clientLogin } from "@/lib/api";
import { setClientToken } from "@/lib/client-auth";

const schema = z.object({
  email: z.email({ message: "Confira o e-mail." }),
  password: z.string().min(1, { message: "Digite sua senha." }),
});

export default function ClientLoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit({ email, password }: z.infer<typeof schema>) {
    setError("");
    try {
      const { token } = await clientLogin(email, password);
      setClientToken(token);
      router.replace("/cliente");
    } catch (e) {
      setError((e instanceof ApiError && e.serverMessage) || "Não foi possível entrar agora. Tente de novo.");
    }
  }

  return (
    <AccessScreen title="Acompanhe seus recebimentos" lead="Área dos clientes da CP.">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-[18px]">
          <AccessField
            control={form.control}
            name="email"
            label="E-mail"
            type="email"
            placeholder="seu@email.com"
            autoComplete="username"
          />
          <AccessField
            control={form.control}
            name="password"
            label="Senha"
            type="password"
            placeholder="••••••••"
            autoComplete="current-password"
          />
          {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
          <Button type="submit" className="h-11 rounded-full text-base font-bold" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Entrando..." : "Entrar"}
          </Button>
        </form>
      </Form>
      <p className="text-sm text-muted-foreground">
        Esqueceu a senha? Peça um novo link à Carol pelo WhatsApp.
      </p>
    </AccessScreen>
  );
}
