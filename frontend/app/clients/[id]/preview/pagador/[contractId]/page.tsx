import { PayerView } from "@/components/portal/payer-view"

export default async function PreviewPayerPage({ params }: { params: Promise<{ contractId: string }> }) {
  const { contractId } = await params
  return <PayerView contractId={Number(contractId)} />
}
