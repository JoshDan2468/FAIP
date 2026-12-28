import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuTrigger,
} from "@/components/ui/action-menu";
import { AppearanceProvider, useAppearance } from "@/components/ui/appearance-provider";
import { RadixSelectField } from "@/components/ui/fields";
import { SelectItem } from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";

if (!HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView = vi.fn();
}
if (!HTMLElement.prototype.hasPointerCapture) {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
}
if (!window.PointerEvent) {
  window.PointerEvent = MouseEvent as typeof PointerEvent;
}

function openByPointer(element: HTMLElement) {
  fireEvent.pointerDown(element, { button: 0, ctrlKey: false, pointerType: "mouse" });
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
});

function AppearanceProbe() {
  const appearance = useAppearance();
  return (
    <div>
      <span>{appearance.preference}</span>
      <button onClick={() => appearance.setPreference("dark")}>Use dark appearance</button>
    </div>
  );
}

describe("shared Phase A controls", () => {
  it("uses the approved light workspace appearance by default", async () => {
    render(
      <AppearanceProvider>
        <AppearanceProbe />
      </AppearanceProvider>,
    );
    expect(screen.getByText("light")).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"));
  });

  it("provides a themed Radix select with a selected option", async () => {
    render(
      <RadixSelectField label="Asset status" defaultValue="active">
        <SelectItem value="active">Active</SelectItem>
        <SelectItem value="archived">Archived</SelectItem>
      </RadixSelectField>,
    );
    const trigger = screen.getByRole("combobox", { name: "Asset status" });
    expect(trigger).toHaveTextContent("Active");
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(await screen.findByRole("option", { name: "Archived" })).toBeInTheDocument();
  });

  it("searches options and returns the selected value", async () => {
    const onValueChange = vi.fn();
    render(
      <SearchableSelect
        label="Project"
        value="north"
        onValueChange={onValueChange}
        options={[
          { value: "north", label: "North field", keywords: ["offshore"] },
          { value: "south", label: "South field" },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Project" }));
    const search = await screen.findByLabelText("Search options...");
    fireEvent.change(search, { target: { value: "south" } });
    fireEvent.click(await screen.findByRole("option", { name: "South field" }));
    expect(onValueChange).toHaveBeenCalledWith("south");
  });

  it("opens and dismisses the shared action menu by selection", async () => {
    const onSelect = vi.fn();
    render(
      <ActionMenu>
        <ActionMenuTrigger asChild>
          <button>Project actions</button>
        </ActionMenuTrigger>
        <ActionMenuContent>
          <ActionMenuItem onSelect={onSelect}>Edit project</ActionMenuItem>
        </ActionMenuContent>
      </ActionMenu>,
    );
    openByPointer(screen.getByRole("button", { name: "Project actions" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit project" }));
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("dismisses the action menu with Escape and restores trigger focus", async () => {
    render(
      <ActionMenu>
        <ActionMenuTrigger asChild>
          <button>Workspace actions</button>
        </ActionMenuTrigger>
        <ActionMenuContent>
          <ActionMenuItem>Open settings</ActionMenuItem>
        </ActionMenuContent>
      </ActionMenu>,
    );
    const trigger = screen.getByRole("button", { name: "Workspace actions" });
    openByPointer(trigger);
    const item = await screen.findByRole("menuitem", { name: "Open settings" });
    fireEvent.keyDown(item, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("menuitem", { name: "Open settings" })).toBeNull(),
    );
    expect(trigger).toHaveFocus();
  });

  it("persists appearance and applies the root theme class", async () => {
    render(
      <AppearanceProvider>
        <AppearanceProbe />
      </AppearanceProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Use dark appearance" }));
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
    expect(window.localStorage.getItem("faip-appearance")).toBe("dark");
  });
});
