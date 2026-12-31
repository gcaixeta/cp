import { PayerView } from "@/components/portal/payer-view";

export default async function ClientPayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PayerView contractId={Number(id)} />;
}
