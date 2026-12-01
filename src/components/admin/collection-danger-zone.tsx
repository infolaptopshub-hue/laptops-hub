"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useHydrated } from "@/lib/ui/use-hydrated";

type Props = { slug: string; title: string; published: boolean };

/** Delete a merchant-made collection (server refuses it while visible or linked from the menu). Products stay. */
export function CollectionDangerZone({ slug, title, published }: Props) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/collections/${encodeURIComponent(slug)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmSlug: confirm }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.message || data.error || `Failed (${res.status})`);
        return;
      }
      router.push("/admin/collections");
      router.refresh();
    } catch {
      setErr("Network error — try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      data-testid="collection-danger-zone"
      className="mt-10 rounded-[var(--adm-radius-lg)] border border-[var(--adm-danger)]/40 bg-[var(--adm-danger-bg)] p-5"
    >
      <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-[var(--adm-danger)]">Danger zone</h2>
      <p className="mt-1 text-sm text-[var(--adm-ink)]">
        Deleting <strong>{title}</strong> removes the collection only; its products are not changed. It cannot be undone.
        {published ? " Hide it from the storefront first." : ""} A menu link to it must be removed in Navigation first.
      </p>
      <label className="mt-4 block text-sm">
        <span className="font-medium">Type handle to confirm: {slug}</span>
        <input
          className="mt-1 w-full max-w-md rounded-lg border border-[var(--adm-border)] bg-white px-3 py-2 font-[family-name:var(--font-mono)] text-sm"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="off"
        />
      </label>
      <button
        type="button"
        disabled={!hydrated || busy || published || confirm !== slug}
        onClick={remove}
        className="mt-3 rounded-lg bg-[var(--adm-danger)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        Delete collection
      </button>
      {err ? (
        <p className="mt-3 text-sm text-[var(--adm-danger)]" role="alert">
          {err}
        </p>
      ) : null}
    </section>
  );
}
