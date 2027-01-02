import { office } from "@/lib/official.functions";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { Route } from "@/routes/_authenticated/admin";
import { FeedbackBox } from "@/components/community-tools";
vi.mock("@/lib/official.functions", () => ({ office: vi.fn() }));
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/device.functions", () => ({ takeDown: vi.fn() }));
vi.mock("@/components/auth-controls", () => ({ SignOutControl: () => null }));
vi.mock("@/lib/community", () => ({ community: rpc }));
vi.mock("@/hooks/use-me", () => ({ useMe: () => ({ userId: "qa" }) }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
vi.mock("@/components/app-shell", () => ({
  Page: ({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) => (
    <main>
      {actions}
      {children}
    </main>
  ),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  createFileRoute: () => (options: unknown) => ({ options }),
}));
afterEach(() => {
  cleanup();
  rpc.mockReset();
});
function open() {
  const Component = Route.options.component as React.ComponentType;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Component />
    </QueryClientProvider>,
  );
}
it("keeps account queries out of a non-owner session", async () => {
  vi.mocked(office).mockClear();
  rpc.mockResolvedValue(false);
  open();
  expect(await screen.findByText("Bu sayfaya erişimin yok.")).toBeVisible();
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(office).not.toHaveBeenCalled();
});
it("shows owner accounts and supports reviewing a ticket", async () => {
  rpc.mockImplementation(async (name, args) =>
    name === "cl_is_owner"
      ? true
      : name === "cl_console"
        ? {
            stats: { total: 1, verified: 1, online: 1 },
            items:
              args.section_in === "accounts"
                ? [{ id: "1", email: "test@example.invalid", username: "qa" }]
                : [
                    {
                      id: "2",
                      category: "bug",
                      state: "new",
                      body: "Mobil görünüm",
                      reporter: "qa",
                    },
                  ],
          }
        : name === "cl_board"
          ? { blocked: false, notices: [] }
          : undefined,
  );
  open();
  expect(
    await screen.findByText("test@example.invalid", {}, { timeout: 5000 }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Geri bildirimler" }));
  await screen.findByText("Mobil görünüm");
  fireEvent.keyDown(screen.getByLabelText("Kayıt durumu"), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitemradio", { name: "İnceleniyor" }));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("cl_set_state", { ticket: "2", next_state: "reviewing" }),
  );
});
it("submits a private bug report and clears the form only after success", async () => {
  rpc.mockResolvedValue(undefined);
  render(<FeedbackBox />);
  fireEvent.click(screen.getByText("Hata bildir"));
  const msg = screen.getByLabelText("Mesajın");
  fireEvent.change(msg, { target: { value: "Arama ekranı açılmıyor" } });
  fireEvent.click(screen.getByText("Gönder"));
  await screen.findByText(/Mesajın yönetime ulaştı/);
  expect(rpc).toHaveBeenCalledWith("cl_feedback", {
    body_in: "Arama ekranı açılmıyor",
    category_in: "bug",
  });
  expect(msg).toHaveValue("");
});
it("previews announcements before publication and cancels without sending", async () => {
  rpc.mockImplementation(async (n) =>
    n === "cl_is_owner"
      ? true
      : n === "cl_board"
        ? { blocked: false, notices: [] }
        : { stats: {}, items: [] },
  );
  open();
  fireEvent.click(await screen.findByText("Acil sistem uyarıları"));
  fireEvent.change(screen.getByLabelText("Başlık"), { target: { value: "Örnek" } });
  fireEvent.change(screen.getByLabelText("Duyuru metni"), { target: { value: "Merhaba" } });
  fireEvent.click(screen.getByText("Önizle"));
  expect(await screen.findByRole("dialog")).toHaveTextContent("Merhaba");
  fireEvent.click(screen.getByText("Vazgeç"));
  expect(rpc.mock.calls.some((c) => c[0] === "cl_notice")).toBe(false);
});
it("requires a reason before suspending another member", async () => {
  rpc.mockImplementation(async (n) =>
    n === "cl_is_owner"
      ? true
      : n === "cl_board"
        ? { blocked: false, notices: [] }
        : { stats: {}, items: [{ id: "member", username: "test", email: "test@example.invalid" }] },
  );
  open();
  fireEvent.click(await screen.findByText("test@example.invalid"));
  fireEvent.click(screen.getByText("Hesabı kısıtla"));
  const action = screen.getByRole("button", { name: "Uzaklaştır" });
  expect(action).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/gerekçe/), { target: { value: "test" } });
  fireEvent.click(action);
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("cl_restrict", {
      member_in: "member",
      days_in: 1,
      reason_in: "test",
    }),
  );
});
it.each([true, false])(
  "confirms changes separately from email verification, current badge %s",
  async (badged) => {
    rpc.mockImplementation(async (n) =>
      n === "cl_is_owner"
        ? true
        : n === "cl_board"
          ? { blocked: false, notices: [] }
          : {
              stats: {},
              items: [
                {
                  id: "member",
                  username: "test",
                  email: "test@example.invalid",
                  verified: true,
                  badged,
                },
              ],
            },
    );
    open();
    fireEvent.click(await screen.findByText("test@example.invalid"));
    const label = badged ? "Rozeti kaldır" : "Kırmızı rozet ver";
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(rpc.mock.calls.some((c) => c[0] === "cl_badge")).toBe(false);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("@test");
    fireEvent.click(screen.getByRole("button", { name: label }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith("cl_badge", { member_in: "member", enabled_in: !badged }),
    );
  },
);
it("sends a standalone in-app notification only after preview and confirmation", async () => {
  rpc.mockImplementation(async (n) =>
    n === "cl_is_owner"
      ? true
      : n === "cl_board"
        ? { blocked: false, notices: [], broadcasts: [] }
        : { stats: {}, items: [] },
  );
  open();
  fireEvent.click(await screen.findByText("Resmî hesap ve içerik yönetimi"));
  fireEvent.click(screen.getByText("Bildirim gönder"));
  fireEvent.change(screen.getByLabelText("Bildirim metni"), {
    target: { value: "Örnek bildirim" },
  });
  fireEvent.click(screen.getByText("Bildirimi önizle"));
  expect(await screen.findByRole("dialog")).toHaveTextContent("Örnek bildirim");
  expect(rpc.mock.calls.some((c) => c[0] === "cl_broadcast")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Bildirimi gönder" }));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("cl_broadcast", {
      message_in: null,
      body_in: "Örnek bildirim",
    }),
  );
  expect(rpc.mock.calls.some((c) => c[0] === "cl_notice")).toBe(false);
});

it("requires confirmation for the full trash snapshot, independent of visible rows", async () => {
  rpc.mockImplementation(async (n) =>
    n === "cl_is_owner"
      ? true
      : n === "cl_board"
        ? { blocked: false, notices: [] }
        : { stats: {}, items: [] },
  );
  const fn = vi.mocked(office as (a: { data: { op: string } }) => Promise<unknown>);
  fn.mockImplementation(async ({ data }) => ({
    rows: [],
    next: null,
    ...(data.op === "trashPreview" ? { trash: { count: 27, version: "a".repeat(32) } } : {}),
  }));
  open();
  fireEvent.click(await screen.findByText("Resmî hesap ve içerik yönetimi"));
  fireEvent.click(screen.getByText("Çöp kutusu"));
  const button = () => screen.getByText("Çöp kutusunu boşalt");
  await waitFor(() => expect(button()).toBeEnabled());
  fireEvent.click(button());
  expect(await screen.findByRole("dialog")).toHaveTextContent("27 öğenin tamamı");
  fireEvent.click(screen.getByText("Vazgeç"));
  expect(fn.mock.calls.some(([a]) => a.data.op === "emptyTrash")).toBe(false);
  fireEvent.click(button());
  fireEvent.click(await screen.findByRole("button", { name: "Kalıcı olarak sil" }));
  await waitFor(() =>
    expect(fn).toHaveBeenCalledWith({ data: { op: "emptyTrash", version: "a".repeat(32) } }),
  );
});

it("navigates to filtered results even for the current summary card", async () => {
  rpc.mockImplementation(async (n) =>
    n === "cl_is_owner"
      ? true
      : n === "cl_board"
        ? { blocked: false, notices: [] }
        : { stats: { total: 3, online: 1, reports: 0, feedback: 0 }, items: [] },
  );
  open();
  const nav = await screen.findByRole("navigation", { name: "Yönetim listeleri" });
  const scroll = vi.fn();
  nav.scrollIntoView = scroll;
  for (const [title, section, filter, message] of [
    ["Toplam hesap", "accounts", "all", "Bu filtrede kayıt yok."],
    ["Şu an aktif", "accounts", "online", "Son 2 dakikada aktif hesap yok."],
    ["Açık şikâyet", "reports", "open", "Açık şikâyet yok."],
    ["Açık geri bildirim", "feedback", "open", "Açık geri bildirim yok."],
    ["Toplam hesap", "accounts", "all", "Bu filtrede kayıt yok."],
  ] as const) {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(title) }));
    expect(nav).toHaveFocus();
    expect(screen.getByLabelText("Filtre")).toHaveTextContent(
      filter === "all" ? "Tümü" : filter === "online" ? "Aktif" : "Açık",
    );
    expect(await screen.findByText(message)).toBeVisible();
    expect(rpc).toHaveBeenCalledWith("cl_console", {
      section_in: section,
      filter_in: filter,
      term: "",
      page_in: 0,
    });
  }
  expect(scroll).toHaveBeenCalledTimes(5);
});
it("refreshes the open content catalog from the dashboard refresh button", async () => {
  rpc.mockImplementation(async (n) =>
    n === "cl_is_owner"
      ? true
      : n === "cl_board"
        ? { blocked: false, notices: [] }
        : { stats: {}, items: [] },
  );
  const fn = vi.mocked(office as (a: { data: { op: string } }) => Promise<unknown>);
  let gone = false;
  fn.mockImplementation(async () => ({
    rows: gone
      ? []
      : [
          {
            kind: "post",
            ref: "demo",
            author: "qa",
            body: "old reply",
            created: "2026-12-30T11:00:00Z",
          },
        ],
    next: null,
  }));
  open();
  fireEvent.click(await screen.findByText("Resmî hesap ve içerik yönetimi"));
  fireEvent.click(screen.getByText("Tüm içerikler"));
  expect(await screen.findByText("old reply")).toBeVisible();
  gone = true;
  fireEvent.click(screen.getByRole("button", { name: "Yenile" }));
  await waitFor(() => expect(screen.queryByText("old reply")).toBeNull());
});

it("shows deleted content to the owner without linking to a live post", async () => {
  rpc.mockImplementation(async (n) =>
    n === "cl_is_owner"
      ? true
      : n === "cl_board"
        ? { blocked: false, notices: [] }
        : { stats: {}, items: [] },
  );
  const fn = vi.mocked(office as (a: { data: { op: string; mode?: string } }) => Promise<unknown>);
  fn.mockImplementation(async ({ data }) => ({
    rows:
      data.op === "list" && data.mode === "bin"
        ? [
            {
              kind: "post",
              author: "qa",
              ref: "one",
              path: "trash/one",
              removed: "2026-12-30T12:00:00Z",
              body: "Silinen test gönderisi",
            },
          ]
        : [],
    next: null,
    ...(data.op === "trashPreview" ? { trash: { count: 1, version: "b".repeat(32) } } : {}),
  }));
  open();
  fireEvent.click(await screen.findByText("Resmî hesap ve içerik yönetimi"));
  fireEvent.click(screen.getByText("Çöp kutusu"));
  expect(await screen.findByText("Silinen test gönderisi")).toBeVisible();
  expect(screen.queryByText("Gönderiyi aç")).toBeNull();
});
