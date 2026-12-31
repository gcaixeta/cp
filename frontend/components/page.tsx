import type { ReactNode } from "react"
import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { cn } from "@/lib/utils"

/** Content area, beside the sidebar on the computer and between the bars on the phone */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className="lg:ml-59">
      <div className={cn("flex max-w-[1240px] flex-col gap-5 px-4 pt-5 pb-28 sm:px-8 lg:pt-8 lg:pb-16", className)}>{children}</div>
    </main>
  )
}

interface PageHeaderProps {
  title: string
  description?: ReactNode
  back?: { href: string; label: string }
  children?: ReactNode
}

export function PageHeader({ title, description, back, children }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-1">
      {back && (
        <Link href={back.href} className="-ml-1 inline-flex min-h-11 items-center gap-1 self-start rounded-full pr-3 font-semibold text-primary hover:underline">
          <ChevronLeft className="size-5" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-bold tracking-tight sm:text-[34px]">{title}</h1>
          {description && <p className="max-w-[62ch] text-muted-foreground">{description}</p>}
        </div>
        {children}
      </div>
    </header>
  )
}

export function LoadError({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-card p-6">
      <p className="font-semibold text-destructive">{children}</p>
      <button type="button" onClick={onRetry} className="min-h-11 font-bold text-primary underline underline-offset-4">
        Tentar de novo
      </button>
    </div>
  )
}
