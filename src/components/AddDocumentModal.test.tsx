import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const upload = vi.hoisted(() => vi.fn());
vi.mock("../lib/supabase", () => ({ supabase: { storage: { from: () => ({ upload }) } } }));
vi.mock("../lib/crypto", () => ({ encryptBytes: async (b: Uint8Array) => b }));

import AddDocumentModal from "./AddDocumentModal";

const textFile = (name: string) => {
  const file = new File(["hello"], name);
  file.arrayBuffer = async () => new TextEncoder().encode("hello").buffer as ArrayBuffer; // missing in jsdom
  return { path: "", name, file };
};

const onAdd = vi.fn();
const onClose = vi.fn();
function renderWith(names: string[]) {
  render(
    <AddDocumentModal folders={[{ id: "f1", name: "TIN" }]} defaultFolderId="f1" preloadedFiles={names.map(textFile)}
      encKey="key" userId="u1" profileId="p1" onAdd={onAdd} onClose={onClose} />,
  );
  return userEvent.setup();
}

beforeEach(() => {
  onAdd.mockClear(); onClose.mockClear();
  upload.mockReset().mockResolvedValue({ error: null });
});
afterEach(cleanup);

it("saves every file, then closes", async () => {
  const user = renderWith(["a.txt", "b.txt", "c.txt"]);
  await user.click(screen.getByRole("button", { name: "Save 3 files" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(onAdd).toHaveBeenCalledTimes(3);
});

it("stays open, names the files that failed, and retries only those", async () => {
  upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error("boom") });
  const user = renderWith(["a.txt", "b.txt", "c.txt"]);
  await user.click(screen.getByRole("button", { name: "Save 3 files" }));

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toMatch(/Saved 2 of 3 files\. Not saved: "b\.txt"\./);
  expect(onClose).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(onAdd.mock.calls.map(([d]) => d.name)).toEqual(["a", "c", "b"]);
});

it("refuses an unsupported file dropped on a category", () => {
  renderWith(["evil.exe"]);
  expect(screen.getByRole("alert").textContent).toMatch(/"evil\.exe" is not a supported file type/);
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
});
