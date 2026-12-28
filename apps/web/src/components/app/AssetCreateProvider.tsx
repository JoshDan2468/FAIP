import { useCallback, useRef, useState, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  pipelineAssetSchema,
  type EngineeringAsset,
  type PipelineAssetInput,
} from "@faip/contracts";
import { AssetCreateContext, type AssetCreateOptions } from "@/components/app/AssetCreateContext";
import { AssetForm } from "@/components/app/AssetForm";
import { workspaceRequest } from "@/lib/workspace-client";
import { feedback } from "@/lib/feedback";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function AssetCreateProvider({
  organisationId,
  children,
}: {
  organisationId: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [options, setOptions] = useState<AssetCreateOptions | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const openAssetCreate = useCallback((next: AssetCreateOptions) => {
    triggerRef.current =
      next.trigger ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setOptions(next);
  }, []);

  async function save(input: PipelineAssetInput): Promise<EngineeringAsset> {
    const saved = await workspaceRequest(
      `/organisations/${organisationId}/assets`,
      pipelineAssetSchema,
      "POST",
      input,
    );
    feedback.success("asset-create", `Asset saved as revision ${saved.version}.`);
    return saved;
  }

  function finish() {
    setOptions(null);
    void router.invalidate().catch(() => {
      feedback.warning(
        "asset-create",
        "Asset saved, but the page could not refresh. Reload to view it.",
      );
    });
  }

  return (
    <AssetCreateContext.Provider value={{ openAssetCreate }}>
      {children}
      <Dialog open={Boolean(options)} onOpenChange={(open) => !open && setOptions(null)}>
        {options && (
          <DialogContent
            className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[880px] flex-col overflow-hidden rounded-2xl p-0"
            onCloseAutoFocus={(event) => {
              if (!triggerRef.current?.isConnected) return;
              event.preventDefault();
              triggerRef.current.focus();
              triggerRef.current = null;
            }}
          >
            <DialogHeader className="shrink-0 border-b border-border bg-background px-6 py-5 pr-12">
              <DialogTitle>Add pipeline asset</DialogTitle>
              <DialogDescription>
                Record the asset identification and design specifications using the displayed units.
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              <AssetForm
                initialProjects={options.projects}
                selectedProject={options.selectedProject}
                pinnedProject={Boolean(options.selectedProject)}
                organisationId={organisationId}
                onSave={save}
                onSaved={finish}
                onCancel={() => setOptions(null)}
                onReload={() => void router.invalidate()}
              />
            </div>
          </DialogContent>
        )}
      </Dialog>
    </AssetCreateContext.Provider>
  );
}
