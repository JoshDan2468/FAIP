import { createContext } from "react";
import type { EngineeringProject } from "@faip/contracts";
import type { z } from "zod";
import type { projectListSchema } from "@faip/contracts";

export type AssetCreateOptions = {
  projects: z.infer<typeof projectListSchema>;
  selectedProject: EngineeringProject | null;
  trigger?: HTMLElement | null;
};

export type AssetCreateContextValue = {
  openAssetCreate(options: AssetCreateOptions): void;
};

export const AssetCreateContext = createContext<AssetCreateContextValue | null>(null);
