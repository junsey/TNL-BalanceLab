"use client";
import { useRef } from "react";
import { z } from "zod";
import type { usePlaytestProfile } from "./use-profile";
export function usePlaytestStart(state: ReturnType<typeof usePlaytestProfile>) {
  const sending = useRef(false);
  return async (kind: "random" | "coliseum", level: number | null) => {
    const profile = state.data?.profile;
    if (
      !profile ||
      state.busy ||
      state.pending ||
      profile.activeEncounterId ||
      sending.current
    )
      return;
    sending.current = true;
    const operationId = crypto.randomUUID();
    try {
      const response = await state.submit(
        {
          action: "start",
          request: {
            operationId,
            expectedRevision: profile.revision,
            kind,
            level,
          },
        },
        operationId,
        "Encuentro preparado",
      );
      if (response) {
        const r = z
          .object({ result: z.object({ encounterId: z.uuid() }) })
          .parse(response.result).result;
        window.location.assign("/playtest/combat/" + r.encounterId);
      }
    } finally {
      sending.current = false;
    }
  };
}
