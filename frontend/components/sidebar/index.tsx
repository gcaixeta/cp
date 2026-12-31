"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Banknote, ClipboardList, FileText, Home, LogOut, Menu, MessageCircle, SlidersHorizontal, Users, type LucideIcon } from "lucide-react"
import { Logo } from "@/components/logo"
import { SettingsDialog } from "@/components/settings-dialog"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { logout } from "@/lib/auth"
import { cn } from "@/lib/utils"

const items: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Hoje", icon: Home },
  { href: "/payments", label: "Pagamentos", icon: Banknote },
  { href: "/payment-groups", label: "Contratos", icon: ClipboardList },
  { href: "/clients", label: "Clientes", icon: Users },
  { href: "/whatsapp", label: "WhatsApp", icon: MessageCircle },
  { href: "/reports", label: "Relatórios", icon: FileText },
]
/** The rest goes in "Mais" on the phone */
const PHONE_ITEMS = 4

const itemClass =
  "flex min-h-[46px] w-full items-center gap-3 rounded-lg px-3.5 text-left font-semibold text-sidebar-foreground transition-colors hover:bg-sidebar-accent"

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`))

function Brand({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5 bg-primary text-primary-foreground", className)}>
      <Logo className="size-11" />
      <span className="text-[13px] leading-snug">
        <b className="block text-[15px] leading-tight text-gold">Carolina Peres</b>
        Assessoria e Cobrança
      </span>
    </Link>
  )
}

export function Sidebar() {
  const pathname = usePathname()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const phoneItems = items.slice(0, PHONE_ITEMS)
  const moreItems = items.slice(PHONE_ITEMS)

  const renderItem = ({ href, label, icon: Icon }: (typeof items)[number]) => {
    const active = isActive(pathname, href)
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(itemClass, active && "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary")}
      >
        <Icon className={cn("size-5", active && "text-gold")} aria-hidden />
        {label}
      </Link>
    )
  }

  const settingsButton = (
    <button type="button" onClick={() => setSettingsOpen(true)} className={itemClass}>
      <SlidersHorizontal className="size-5" aria-hidden />
      Configurações
    </button>
  )
  const logoutButton = (
    <button type="button" onClick={logout} className={itemClass}>
      <LogOut className="size-5" aria-hidden />
      Sair
    </button>
  )

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-59 flex-col gap-6 overflow-y-auto border-r border-sidebar-border bg-sidebar pb-6 lg:flex">
        <Brand className="px-4 py-5" />
        <nav aria-label="Principal" className="grid gap-1 px-3.5">{items.map(renderItem)}</nav>
        <div className="mt-auto grid gap-1 px-3.5">
          {settingsButton}
          {logoutButton}
        </div>
      </aside>

      <header className="lg:hidden"><Brand className="px-4 py-3" /></header>
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t bg-card px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden">
        {phoneItems.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn("flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold text-sidebar-foreground", active && "bg-primary text-white")}
            >
              <Icon className={cn("size-5", active && "text-gold")} aria-hidden />
              {label}
            </Link>
          )
        })}
        <Sheet>
          <SheetTrigger className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold text-sidebar-foreground">
            <Menu className="size-5" aria-hidden />
            Mais
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-3xl p-4 pt-5">
            <SheetTitle className="px-3.5 text-xl font-bold">Mais</SheetTitle>
            <SheetDescription className="sr-only">Outras telas e configurações</SheetDescription>
            <div className="grid gap-1">
              {moreItems.map((item) => <SheetClose key={item.href} asChild>{renderItem(item)}</SheetClose>)}
              <SheetClose asChild>{settingsButton}</SheetClose>
              {logoutButton}
            </div>
          </SheetContent>
        </Sheet>
      </nav>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </>
  )
}
