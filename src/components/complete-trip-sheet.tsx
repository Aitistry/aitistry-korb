"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { parseEuro } from "@/lib/format";
import { STORES } from "@/lib/stores";
import type { Scope } from "@/lib/types";
import { useApp } from "./app-context";
import { Chip, Field, Sheet, inputClass, primaryButton } from "./ui";

export function CompleteTripSheet({ open, onClose, scope, count }: { open: boolean; onClose: () => void; scope: Scope; count: number }) {
  return (
    <Sheet open={open} onClose={onClose} title="Einkauf abschließen">
      {open && <CompleteTripForm scope={scope} count={count} onClose={onClose} />}
    </Sheet>
  );
}

function CompleteTripForm({ scope, count, onClose }: { scope: Scope; count: number; onClose: () => void }) {
  const { completeTrip, myStatus } = useApp();
  const [store, setStore] = useState(myStatus?.store ?? "");
  const [total, setTotal] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const ok = await completeTrip(scope, store.trim() || null, total ? parseEuro(total) : null);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <div className="space-y-4">
      <p className="text-stone-600">
        <b>{count}</b> abgehakte {count === 1 ? "Artikel wird" : "Artikel werden"} aus der Liste entfernt und im Verlauf gespeichert.
        {scope === "shared" && myStatus && " Dein „Im Laden“-Status wird beendet."}
      </p>
      <Field label="Wo eingekauft? (optional)" group>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {STORES.slice(0, 7).map((s) => (
            <Chip key={s.name} active={store === s.name} onClick={() => setStore(store === s.name ? "" : s.name)}>
              {s.name}
            </Chip>
          ))}
        </div>
        <input className={inputClass} value={store} onChange={(e) => setStore(e.target.value)} placeholder="Anderer Laden" maxLength={40} />
      </Field>
      <Field label="Betrag laut Kassenbon (optional)">
        <input className={inputClass} value={total} onChange={(e) => setTotal(e.target.value)} inputMode="decimal" placeholder="z. B. 42,90 €" />
      </Field>
      <button onClick={submit} disabled={busy} className={`${primaryButton} w-full`}>
        {busy && <Loader2 size={18} className="animate-spin" />} Abschließen & speichern
      </button>
    </div>
  );
}
