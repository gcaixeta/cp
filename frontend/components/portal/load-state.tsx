import { Button } from "@/components/ui/button";
import type { PortalData } from "./portal-context";

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-3.5 text-muted-foreground">{children}</p>;
}

/** Shown in place of the content while `data` is not there yet */
export function LoadState({ of }: { of: PortalData<unknown> }) {
  if (of.error === undefined) {
    return <p role="status" className="py-10 text-center text-muted-foreground">Carregando...</p>;
  }
  return (
    <div role="alert" className="flex flex-col items-center gap-4 py-10 text-center">
      <p>Não foi possível carregar agora. Confira sua internet e tente de novo.</p>
      <Button className="h-11 rounded-full px-5 font-bold" onClick={of.reload}>
        Tentar de novo
      </Button>
    </div>
  );
}
