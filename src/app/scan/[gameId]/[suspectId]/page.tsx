import { Suspense } from "react";
import { ScanClient } from "./ScanClient";

export const metadata = { title: "Interrogation" };

export default function ScanPage({ params }: PageProps<"/scan/[gameId]/[suspectId]">) {
  return (
    <Suspense fallback={<main className="noir-bg flex-1" />}>
      <ScanClient params={params} />
    </Suspense>
  );
}
