"use client";

import dynamic from "next/dynamic";
import { LoadingState } from "@/components/ui/StateFeedback";
import type { InteractiveMapClientProps } from "./InteractiveMapClient";

const DynamicInteractiveMap = dynamic(
  () => import("./InteractiveMapClient"),
  {
    ssr: false,
    loading: () => (
      <LoadingState
        minHeightClass="h-full min-h-[360px]"
        message="Menyiapkan peta interaktif Tembalang..."
        description="Memuat kanvas OpenStreetMap, penanda harga, dan status kepadatan warung."
      />
    ),
  }
);

export type TembalangMapProps = InteractiveMapClientProps;

export function TembalangMap(props: TembalangMapProps) {
  return (
    <div
      data-testid="tembalang-map-frame"
      className="relative flex flex-col w-full min-h-[360px] sm:h-[65vh] rounded-2xl border border-border overflow-hidden bg-surface-muted"
    >
      <DynamicInteractiveMap {...props} />
    </div>
  );
}
