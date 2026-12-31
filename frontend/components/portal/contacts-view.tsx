import { ContactList, Panel } from "./contact-list";
import { PageTitle, PortalMain } from "./portal-shell";

export function ContactsView() {
  return (
    <PortalMain>
      <PageTitle>Contatos</PageTitle>
      <p className="max-w-[62ch] text-muted-foreground">
        Quando a CP falou com cada pagador, e quando ele respondeu.
      </p>
      <Panel>
        <ContactList />
      </Panel>
    </PortalMain>
  );
}
