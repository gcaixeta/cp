import { Logo } from "@/components/logo";

/** Brand panel and content used before signing in */
export function AccessScreen({ title, lead, children }: {
  title: string;
  lead: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col bg-card text-base md:flex-row">
      <div className="flex flex-col items-center justify-center gap-[22px] bg-primary p-8 text-center text-primary-foreground md:flex-1 md:p-10">
        <Logo className="w-[110px] md:w-[250px]" />
        <p>
          <b className="block text-[28px] leading-[1.1] font-bold text-gold">Carolina Peres</b>
          Assessoria e Cobrança
        </p>
      </div>
      <div className="flex flex-col gap-[18px] px-[clamp(20px,6vw,110px)] py-10 md:flex-1 md:justify-center">
        <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] md:text-[34px]">{title}</h1>
        <p className="max-w-[62ch] text-muted-foreground">{lead}</p>
        {children}
      </div>
    </main>
  );
}
