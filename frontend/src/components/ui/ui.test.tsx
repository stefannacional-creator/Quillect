// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ConfirmProvider, useConfirm } from "@/components/providers/ConfirmProvider";
import { Button, Field, Input, Pagination, Segmented, StatusBadge } from "@/components/ui";

afterEach(cleanup);

describe("Button", () => {
  it("is disabled and busy while loading, so it can't be double-submitted", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>
    );
    const button = screen.getByRole("button", { name: /save/i });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("Field", () => {
  it("links the label, the control and the error message", () => {
    render(
      <Field label="Email" error="Enter a valid email">
        <Input />
      </Field>
    );
    const input = screen.getByLabelText("Email");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)?.textContent).toBe("Enter a valid email");
  });
});

describe("StatusBadge", () => {
  it("shows a readable label for each status", () => {
    render(
      <>
        <StatusBadge status="draft" />
        <StatusBadge status="published" />
        <StatusBadge status="archived" />
      </>
    );
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.getByText("Published")).toBeTruthy();
    expect(screen.getByText("Archived")).toBeTruthy();
  });
});

describe("Pagination", () => {
  it("disables Previous on the first page and Next on the last", () => {
    const { rerender } = render(<Pagination page={1} totalPages={3} onChange={() => {}} />);
    expect((screen.getByLabelText("Previous page") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Next page") as HTMLButtonElement).disabled).toBe(false);

    rerender(<Pagination page={3} totalPages={3} onChange={() => {}} />);
    expect((screen.getByLabelText("Next page") as HTMLButtonElement).disabled).toBe(true);
  });

  it("renders nothing for a single page", () => {
    const { container } = render(<Pagination page={1} totalPages={1} onChange={() => {}} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("Segmented", () => {
  it("behaves as a radio group and reports the choice", () => {
    const onChange = vi.fn();
    render(
      <Segmented
        label="Style"
        value="a"
        options={[
          { value: "a", label: "Alpha" },
          { value: "b", label: "Beta" },
        ]}
        onChange={onChange}
      />
    );
    expect(screen.getByRole("radio", { name: "Alpha" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Beta" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });
});

describe("useConfirm", () => {
  beforeAll(() => {
    // jsdom doesn't implement the native dialog methods.
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute("open");
    };
  });

  function Harness({ onResult }: { onResult: (value: boolean) => void }) {
    const confirm = useConfirm();
    return (
      <button
        onClick={async () =>
          onResult(await confirm({ title: "Archive this?", confirmLabel: "Archive" }))
        }
      >
        open
      </button>
    );
  }

  it("resolves true when confirmed and false when cancelled", async () => {
    const onResult = vi.fn();
    render(
      <ConfirmProvider>
        <Harness onResult={onResult} />
      </ConfirmProvider>
    );

    fireEvent.click(screen.getByText("open"));
    fireEvent.click(await screen.findByRole("button", { name: "Archive" }));
    await waitFor(() => expect(onResult).toHaveBeenLastCalledWith(true));

    fireEvent.click(screen.getByText("open"));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(onResult).toHaveBeenLastCalledWith(false));
  });
});
