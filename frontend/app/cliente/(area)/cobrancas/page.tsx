import { Suspense } from "react";
import { CollectionsView } from "@/components/portal/collections-view";

export default function ClientCollectionsPage() {
  return (
    <Suspense>
      <CollectionsView />
    </Suspense>
  );
}
