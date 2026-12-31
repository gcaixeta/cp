"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { AccessField } from "@/components/portal/access-field";
import { AccessScreen } from "@/components/portal/access-screen";
import { LoadState } from "@/components/portal/load-state";
import { usePortalData } from "@/components/portal/portal-context";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { acceptInvite, ApiError, fetchInvite, type InviteDetails } from "@/lib/api";
import { CLIENT_LOGIN_PATH, setClientToken } from "@/lib/client-auth";

/** 410: expired, already used or replaced. 400: the link was cut when copied. */
const isInvalidLink = (error: unknown) => error instanceof ApiError && [400, 410].includes(error.status);

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** Opened from /cliente/convite#TOKEN. What comes after "#" never reaches the server, so it stays out of the logs. */
export default function InvitePage() {
  const token = useSyncExternalStore(subscribeToHash, () => window.location.hash.slice(1), () => null);
  if (token === null) return null;
  return token ? <Invite key={token} token={token} /> : <InvalidLink />;
}

function Invite({ token }: { token: string }) {
  const invite = usePortalData(useCallback(() => fetchInvite(token), [token]));
  const [expired, setExpired] = useState(false);

  if (expired || isInvalidLink(invite.error)) return <InvalidLink />;
  if (!invite.data) {
    return (
      <AccessScreen title="Acompanhe seus recebimentos" lead="Área dos clientes da CP.">
        <LoadState of={invite} />
      </AccessScreen>
    );
  }
  return <PasswordForm token={token} invite={invite.data} onExpired={() => setExpired(true)} />;
}

function InvalidLink() {
  return (
    <AccessScreen title="Este link venceu" lead="Por segurança, o convite vale por poucos dias e só pode ser usado uma vez.">
      <p>Peça um novo link à Carol pelo WhatsApp. Se você já criou sua senha, é só entrar.</p>
      <Button asChild className="h-11 rounded-full text-base font-bold">
        <Link href={CLIENT_LOGIN_PATH}>Já tenho senha</Link>
      </Button>
    </AccessScreen>
  );
}

// BCrypt, used by the API, reads at most 72 bytes
const fitsBcrypt = (password: string) => new TextEncoder().encode(password).length <= 72;

const schema = z
  .object({
    email: z.email({ message: "Confira o e-mail." }),
    password: z
      .string()
      .min(8, { message: "Use pelo menos 8 caracteres." })
      .refine(fitsBcrypt, { message: "Use uma senha mais curta." }),
    confirmation: z.string(),
  })
  .refine((v) => v.password === v.confirmation, {
    path: ["confirmation"],
    message: "As senhas estão diferentes.",
  });

function PasswordForm({ token, invite, onExpired }: {
  token: string;
  invite: InviteDetails;
  onExpired: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const firstAccess = invite.email === null;
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: invite.email ?? "", password: "", confirmation: "" },
  });
  const { isSubmitting } = form.formState;

  async function onSubmit({ email, password }: z.infer<typeof schema>) {
    setError("");
    try {
      const session = await acceptInvite({ token, password, ...(firstAccess && { email }) });
      setClientToken(session.token);
      router.replace("/cliente");
    } catch (e) {
      if (e instanceof ApiError && e.status === 410) {
        onExpired();
      } else {
        setError((e instanceof ApiError && e.serverMessage) || "Não foi possível criar a senha agora. Tente de novo.");
      }
    }
  }

  return (
    <AccessScreen
      title={firstAccess ? "Crie sua senha" : "Crie uma nova senha"}
      lead={`${firstAccess ? "Primeiro acesso" : "Acesso"} de ${invite.clientName}.`}
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-[18px]">
          <AccessField
            control={form.control}
            name="email"
            label="E-mail"
            type="email"
            placeholder="seu@email.com"
            autoComplete="username"
            readOnly={!firstAccess}
          />
          <AccessField
            control={form.control}
            name="password"
            label="Nova senha"
            type="password"
            placeholder="Pelo menos 8 caracteres"
            autoComplete="new-password"
          />
          <AccessField
            control={form.control}
            name="confirmation"
            label="Repita a senha"
            type="password"
            placeholder="••••••••"
            autoComplete="new-password"
          />
          {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
          <Button type="submit" className="h-11 rounded-full text-base font-bold" disabled={isSubmitting}>
            {isSubmitting ? "Criando..." : "Criar senha e entrar"}
          </Button>
        </form>
      </Form>
    </AccessScreen>
  );
}
