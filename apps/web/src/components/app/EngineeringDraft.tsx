import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

const DraftUser = createContext("");
const allowed = new Set([
  "name",
  "description",
  "status",
  "projectId",
  "identifier",
  "assetType",
  "material",
  "insulation",
  "lengthM",
  "outerDiameterMm",
  "wallThicknessMm",
  "designPressureBarg",
  "designTemperatureC",
  "waterDepthM",
]);
export function EngineeringDraftProvider({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  return <DraftUser.Provider value={userId}>{children}</DraftUser.Provider>;
}
export function EngineeringDraft({ kind }: { kind: "project" | "asset" }) {
  const user = useContext(DraftUser);
  return user ? <TabDraft user={user} kind={kind} /> : null;
}
function TabDraft({ user, kind }: { user: string; kind: "project" | "asset" }) {
  const location = useLocation({ select: (state) => state.href });
  const marker = useRef<HTMLDivElement>(null);
  const restoring = useRef(false);
  const [available, setAvailable] = useState(false);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState("");
  const key = "faip-draft:" + user + ":" + kind + ":" + location;
  useEffect(() => {
    if (!user) return;
    const form = marker.current?.closest("form");
    if (!form) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (saved && saved.expires > Date.now()) setAvailable(true);
      else sessionStorage.removeItem(key);
    } catch {
      setStorageUnavailable(true);
    }
    function save() {
      if (restoring.current) return;
      const values: Record<string, string> = {};
      for (const [name, value] of new FormData(form!)) {
        if (allowed.has(name) && typeof value === "string") values[name] = value.slice(0, 2000);
      }
      try {
        sessionStorage.setItem(key, JSON.stringify({ expires: Date.now() + 30 * 60_000, values }));
        setStorageUnavailable(false);
      } catch {
        setStorageUnavailable(true);
      }
    }
    function complete() {
      try {
        sessionStorage.removeItem(key);
        setAvailable(false);
      } catch {
        /* No stored draft. */
      }
    }
    form.addEventListener("input", save);
    form.addEventListener("change", save);
    form.addEventListener("faip-draft-saved", complete);
    return () => {
      form.removeEventListener("input", save);
      form.removeEventListener("change", save);
      form.removeEventListener("faip-draft-saved", complete);
    };
  }, [key, user]);
  function restore() {
    const form = marker.current?.closest("form");
    if (!form) return;
    try {
      const draft = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (!(draft?.expires > Date.now()) || !draft.values || typeof draft.values !== "object") {
        setRestoreMessage(
          "This temporary draft is no longer available. Continue editing or open a saved workspace record.",
        );
        setAvailable(false);
        return;
      }
      const targets: Array<{
        control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
        value: string;
      }> = [];
      let unmatched = false;
      for (const [name, value] of Object.entries(draft.values)) {
        if (!allowed.has(name) || typeof value !== "string") continue;
        const control = Array.from(form.elements).find(
          (element) =>
            (element instanceof HTMLInputElement ||
              element instanceof HTMLTextAreaElement ||
              element instanceof HTMLSelectElement) &&
            element.name === name &&
            !element.disabled &&
            !(element instanceof HTMLInputElement && element.type === "hidden"),
        );
        if (!(
          control instanceof HTMLInputElement ||
          control instanceof HTMLTextAreaElement ||
          control instanceof HTMLSelectElement
        )) {
          unmatched = true;
          continue;
        }
        targets.push({ control, value });
      }
      const changed = targets.filter(({ control, value }) => control.value !== value);
      restoring.current = true;
      for (const { control, value } of changed) {
        const prototype =
          control instanceof HTMLSelectElement
            ? HTMLSelectElement.prototype
            : control instanceof HTMLTextAreaElement
              ? HTMLTextAreaElement.prototype
              : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(control, value);
        control.dispatchEvent(
          new Event(control instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }),
        );
      }
      window.setTimeout(() => {
        restoring.current = false;
        const matched = targets.filter(
          ({ control, value }) => control.isConnected && control.value === value,
        ).length;
        if (changed.length && matched === targets.length && !unmatched)
          setRestoreMessage("Temporary draft restored. Review it before saving to the workspace.");
        else if (!changed.length && targets.length && matched === targets.length && !unmatched)
          setRestoreMessage("The current fields already match this temporary draft.");
        else
          setRestoreMessage(
            "Some draft fields could not be restored. Review your entries before saving.",
          );
        setAvailable(false);
      }, 0);
    } catch {
      restoring.current = false;
      setStorageUnavailable(true);
      setRestoreMessage(
        "The temporary draft could not be restored. Your current entries are unchanged where possible.",
      );
      setAvailable(false);
    }
  }
  return (
    <div ref={marker}>
      {restoreMessage && (
        <p role="status" className="rounded-lg border border-input p-3 text-sm">
          {restoreMessage}
        </p>
      )}
      {storageUnavailable && (
        <p
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
        >
          Temporary draft recovery is unavailable in this tab. Save your work to the workspace when
          ready.
        </p>
      )}
      {available && (
        <div role="status" className="rounded-lg border border-input p-3 text-sm">
          <p>A recent draft is available in this tab.</p>
          <Button type="button" variant="outline" className="mt-2" onClick={restore}>
            Restore draft
          </Button>
        </div>
      )}
    </div>
  );
}
