"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import type { PortalContact, PortalContactsPage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { contactStatus } from "./contact-timeline";
import { contactMoment } from "./format";
import { Empty, LoadState } from "./load-state";
import { usePortal, usePortalData } from "./portal-context";

/** Contacts of one contract or, without `contractId`, of every payer, newest first */
export function ContactList({ contractId }: { contractId?: number }) {
  const { api } = usePortal();
  const [pages, setPages] = useState(1);
  const contacts = usePortalData<PortalContactsPage[]>(
    useCallback(
      () => Promise.all(Array.from({ length: pages }, (_, page) => api.contacts({ contractId, page }))),
      [api, contractId, pages]
    )
  );

  if (!contacts.data) return <LoadState of={contacts} />;
  // A message that arrives between two requests pushes the last one of a page into the next
  const items = [...new Map(contacts.data.flatMap((p) => p.items).map((c) => [c.id, c])).values()];
  if (items.length === 0) return <Empty>Nenhum contato foi necessário ainda.</Empty>;

  return (
    <>
      <ul>
        {items.map((contact) => (
          <ContactRow key={contact.id} contact={contact} showPayer={!contractId} />
        ))}
      </ul>
      {pages < contacts.data[0].totalPages && (
        <Button
          variant="outline"
          className="h-11 self-center rounded-full border-[1.5px] px-5 font-bold shadow-none"
          onClick={() => setPages(pages + 1)}
        >
          Ver contatos mais antigos
        </Button>
      )}
    </>
  );
}

function ContactRow({ contact, showPayer }: { contact: PortalContact; showPayer: boolean }) {
  const { day, time } = contactMoment(contact.sentAt);
  const sent = contact.direction === "OUT";
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 border-t py-3">
      <span className="min-w-[62px] text-[13px] text-muted-foreground">
        {day}
        <b className="block text-base font-bold text-foreground">{time}</b>
      </span>
      <span>
        {showPayer && <b className="block font-bold break-words">{contact.payerName}</b>}
        <span className={cn("block", !sent && "font-bold text-[#175C41]")}>
          {sent ? (showPayer ? "A CP enviou mensagem" : "Mensagem enviada") : "Respondeu"}
        </span>
      </span>
      <small className="text-sm text-muted-foreground">{contactStatus(contact)}</small>
    </li>
  );
}

export function Panel({ children }: { children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3.5 rounded-3xl bg-card p-[18px] shadow-[0_1px_2px_rgb(35_40_71/6%)] md:p-6">
      {children}
    </section>
  );
}
