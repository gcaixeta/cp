import type { PortalContact } from "@/lib/api";
import { cn } from "@/lib/utils";
import { contactMoment } from "./format";

const STATUS = { SENT: "enviada", DELIVERED: "entregue", READ: "lida" } as const;

/** How far a message sent by the CP got; answers have no status */
export const contactStatus = (c: PortalContact) => (c.direction === "OUT" ? STATUS[c.status] : "");

export function ContactTimeline({ contacts }: { contacts: PortalContact[] }) {
  return (
    <ul className="grid">
      {contacts.map((contact) => {
        const { day, time } = contactMoment(contact.sentAt);
        return (
          <li
            key={contact.id}
            className={cn(
              "relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 pb-3.5 pl-[22px]",
              "before:absolute before:top-1.5 before:left-0 before:size-2.5 before:rounded-full",
              "after:absolute after:top-5 after:-bottom-1 after:left-1 after:w-0.5 after:bg-input last:after:hidden",
              contact.direction === "OUT" ? "before:bg-primary" : "before:bg-[#1F7A57]"
            )}
          >
            <span className="col-span-full text-[13px] text-muted-foreground">
              {day}, {time}
            </span>
            <span className="font-semibold">
              {contact.direction === "OUT" ? "A CP enviou mensagem" : "O pagador respondeu"}
            </span>
            <small className="text-sm text-muted-foreground">{contactStatus(contact)}</small>
          </li>
        );
      })}
    </ul>
  );
}
