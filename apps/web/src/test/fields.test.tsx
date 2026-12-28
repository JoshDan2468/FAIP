import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  DateField,
  EmailField,
  NumberField,
  PasswordField,
  RadixSelectField,
  ReadOnlyField,
  SearchField,
  SelectField,
  TextareaField,
  TextField,
} from "@/components/ui/fields";
import { SelectItem } from "@/components/ui/select";

afterEach(cleanup);

describe("shared floating fields", () => {
  it("floats labels on focus and when an input is populated", () => {
    render(<TextField label="Project name" />);
    const input = screen.getByRole("textbox", { name: "Project name" });
    const frame = input.parentElement;
    expect(frame).toHaveAttribute("data-floating", "false");
    fireEvent.focus(input);
    expect(frame).toHaveAttribute("data-floating", "true");
    fireEvent.change(input, { target: { value: "North field" } });
    fireEvent.blur(input);
    expect(frame).toHaveAttribute("data-floating", "true");
  });

  it("associates required, hint and error states with the control", () => {
    render(
      <EmailField
        label="Work email"
        required
        hint="Use your organisation email."
        error="Enter a valid email."
      />,
    );
    const input = screen.getByRole("textbox", { name: "Work email" });
    expect(input).toBeRequired();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input.getAttribute("aria-describedby")).toContain("-error");
    expect(screen.getByText("Enter a valid email.")).toHaveAttribute("aria-live", "polite");
    expect(input.parentElement).toHaveAttribute("data-floating", "true");
  });

  it("supports disabled and read-only states with accessible names", () => {
    render(
      <>
        <TextField label="Disabled value" disabled defaultValue="Pending" />
        <ReadOnlyField label="Workspace ID" value="ws-001" />
      </>,
    );
    expect(screen.getByLabelText("Disabled value")).toBeDisabled();
    expect(screen.getByLabelText("Workspace ID")).toHaveAttribute("readonly");
  });

  it("toggles password visibility without changing the entered value", () => {
    render(<PasswordField label="Account password" defaultValue="example-password" />);
    const input = screen.getByLabelText("Account password");
    const toggle = screen.getByRole("button", { name: "Show account password" });
    expect(input).toHaveAttribute("type", "password");
    fireEvent.click(toggle);
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("example-password");
    expect(screen.getByRole("button", { name: "Hide account password" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("provides semantic select, number, date, textarea and search controls", () => {
    render(
      <>
        <SelectField label="Asset type" defaultValue="flowline">
          <option value="flowline">Flowline</option>
        </SelectField>
        <NumberField label="Length (m)" step="any" />
        <DateField label="Installation date" />
        <TextareaField label="Description" rows={3} />
        <SearchField label="Search projects" />
      </>,
    );
    expect(screen.getByRole("combobox", { name: "Asset type" })).toHaveValue("flowline");
    expect(screen.getByLabelText("Length (m)")).toHaveAttribute("step", "any");
    expect(screen.getByLabelText("Installation date")).toHaveAttribute("type", "date");
    expect(screen.getByRole("textbox", { name: "Description" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search projects" })).toBeInTheDocument();
  });

  it("keeps Radix select labels above placeholders and values in every state", () => {
    render(
      <>
        <RadixSelectField label="Project" placeholder="Choose project">
          <SelectItem value="project-1">North export project</SelectItem>
        </RadixSelectField>
        <RadixSelectField label="Pipeline asset" value="asset-1" disabled>
          <SelectItem value="asset-1">North export flowline</SelectItem>
        </RadixSelectField>
        <RadixSelectField label="Operating scenario" error="Choose a scenario">
          <SelectItem value="scenario-1">Shutdown envelope</SelectItem>
        </RadixSelectField>
      </>,
    );

    const project = screen.getByRole("combobox", { name: "Project" });
    expect(project).toHaveTextContent("Choose project");
    expect(project.parentElement).toHaveAttribute("data-floating", "true");

    const asset = screen.getByRole("combobox", { name: "Pipeline asset" });
    expect(asset).toBeDisabled();
    expect(asset).toHaveTextContent("North export flowline");
    expect(asset.parentElement).toHaveAttribute("data-floating", "true");

    const scenario = screen.getByRole("combobox", { name: "Operating scenario" });
    expect(scenario).toHaveAttribute("aria-invalid", "true");
    expect(scenario.parentElement).toHaveAttribute("data-floating", "true");
    expect(screen.getByText("Choose a scenario")).toBeInTheDocument();

    fireEvent.focus(project);
    expect(project.parentElement).toHaveAttribute("data-floating", "true");
  });
});
