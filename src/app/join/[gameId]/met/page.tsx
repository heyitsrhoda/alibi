import { Suspense } from "react";
import { MetClient } from "./MetClient";

export const metadata = { title: "People you met tonight" };

export default function MetPage({ params }: PageProps<"/join/[gameId]/met">) {
  return (
    <Suspense fallback={<main className="noir-bg flex-1" />}>
      <MetClient params={params} />
    </Suspense>
  );
}
