import { Suspense } from "react";
import { StageClient } from "./StageClient";

export const metadata = { title: "Stage" };

export default function StagePage({ params }: PageProps<"/stage/[gameId]">) {
  return (
    <Suspense fallback={<main className="noir-bg flex-1" />}>
      <StageClient params={params} />
    </Suspense>
  );
}
