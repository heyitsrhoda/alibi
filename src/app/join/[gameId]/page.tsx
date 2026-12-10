import { Suspense } from "react";
import { JoinClient } from "./JoinClient";

export const metadata = { title: "Give your statement" };

export default function JoinPage({ params }: PageProps<"/join/[gameId]">) {
  return (
    <Suspense fallback={<main className="noir-bg flex-1" />}>
      <JoinClient params={params} />
    </Suspense>
  );
}
