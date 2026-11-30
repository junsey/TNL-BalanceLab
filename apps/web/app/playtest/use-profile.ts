"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import type {
  PlaytestProfile,
  playtestCharacterView,
} from "../../../../packages/engine/src/playtest-profile.ts";
import type { PlaytestCatalogItem } from "../../../../packages/engine/src/playtest-equipment.ts";
import type { PlaytestLevel } from "../../../../packages/engine/src/playtest-encounters.ts";
export type PlaytestData = {
  profile: PlaytestProfile;
  characters: ReturnType<typeof playtestCharacterView>[];
  catalog: PlaytestCatalogItem[];
  levels: PlaytestLevel[];
  storage: string;
};
const pendingSchema = z.strictObject({
  operationId: z.uuid(),
  body: z.json(),
  label: z.string().max(200),
});
type Pending = z.infer<typeof pendingSchema>;
export function usePlaytestProfile() {
  const [data, setData] = useState<PlaytestData | null>(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState<Pending | null>(null),
    [loading, setLoading] = useState(true);
  const pendingRef = useRef<Pending | null>(null),
    owner = useRef("");
  const remember = useCallback((value: Pending | null) => {
    pendingRef.current = value;
    setPending(value);
    if (owner.current)
      try {
        const key = "tnl.playtest.pending." + owner.current;
        if (value) localStorage.setItem(key, JSON.stringify(value));
        else localStorage.removeItem(key);
      } catch {
        /* A failed local draft write never confirms a server operation. */
      }
  }, []);
  const load = useCallback(async () => {
    const response = await fetch("/api/playtest", { cache: "no-store" });
    if (!response.ok) {
      const problem = await response.json().catch(() => ({}));
      throw new Error(problem.error ?? "No se pudo cargar el perfil");
    }
    const next = (await response.json()) as PlaytestData;
    owner.current = next.profile.id;
    setError("");
    setData(next);
    let draft = pendingRef.current;
    if (!draft)
      try {
        const stored = localStorage.getItem(
          "tnl.playtest.pending." + owner.current,
        );
        if (stored) draft = pendingSchema.parse(JSON.parse(stored));
      } catch {
        /* Discard an invalid local draft; server state remains authoritative. */
      }
    if (
      draft &&
      next.profile.operations.some((o) => o.id === draft!.operationId)
    ) {
      setMessage(draft.label);
      remember(null);
    } else if (draft) remember(draft);
    return next;
  }, [remember]);
  useEffect(() => {
    load()
      .catch((e) =>
        setError(
          e instanceof Error ? e.message : "No se pudo cargar el perfil",
        ),
      )
      .finally(() => setLoading(false));
  }, [load]);
  const send = useCallback(
    async (draft: Pending) => {
      setBusy(true);
      setError("");
      setMessage("");
      remember(draft);
      try {
        const response = await fetch("/api/playtest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(draft.body),
        });
        const result = await response.json();
        if (!response.ok) {
          if (response.status < 500 && response.status !== 401) remember(null);
          throw new Error(result.error ?? "No se pudo confirmar el guardado");
        }
        remember(null);
        await load();
        setMessage(draft.label);
        return result;
      } catch (e) {
        try {
          const confirmed = await load();
          if (
            confirmed.profile.operations.some((o) => o.id === draft.operationId)
          ) {
            remember(null);
            setMessage(draft.label);
            return {
              result: confirmed.profile.operations.find(
                (o) => o.id === draft.operationId,
              )!.result,
            };
          }
        } catch {
          /* Keep exactly the same request/ID until its result can be recovered. */
        }
        setError(
          e instanceof TypeError
            ? "Se interrumpió la conexión. Consultá el guardado pendiente."
            : e instanceof Error
              ? e.message
              : "No se pudo confirmar el guardado",
        );
      } finally {
        setBusy(false);
      }
    },
    [load, remember],
  );
  const submit = useCallback(
    async (body: unknown, operationId: string, label: string) => {
      if (pendingRef.current) {
        setError(
          "Hay un guardado sin confirmar. Reintentá esa misma operación primero.",
        );
        return;
      }
      return send(pendingSchema.parse({ body, operationId, label }));
    },
    [send],
  );
  return {
    data,
    error,
    message,
    busy,
    pending,
    loading,
    load,
    submit,
    retry: () =>
      pendingRef.current ? send(pendingRef.current) : Promise.resolve(),
  };
}
