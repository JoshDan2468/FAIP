import { createContext, useContext } from "react";

export const ProjectCreateContext = createContext<{
  openProjectCreate: (trigger?: HTMLElement | null) => void;
}>({
  openProjectCreate: () => undefined,
});

export function useProjectCreate() {
  return useContext(ProjectCreateContext);
}
