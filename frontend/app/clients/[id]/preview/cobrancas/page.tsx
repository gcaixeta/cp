import { Suspense } from "react"
import { CollectionsView } from "@/components/portal/collections-view"

export default function PreviewCollectionsPage() {
  return (
    <Suspense>
      <CollectionsView />
    </Suspense>
  )
}
