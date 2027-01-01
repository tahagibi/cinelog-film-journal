import { SaveList } from "@/components/save-list";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Collections, FilmActions } from "@/components/collections";

vi.mock("@/hooks/use-me", () => ({ useMe: () => ({ userId: "lists-test" }) }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));

it("creates a private film list, prevents duplicates and discards cancelled edits", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const button = (name: string) =>
    Array.from(document.querySelectorAll("button")).find((b) => b.textContent === name)!;
  const click = async (name: string) => {
    await act(async () => button(name).click());
  };
  function type(title: string) {
    const input = document.querySelector<HTMLInputElement>('[role="dialog"] input')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, title);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  try {
    await act(async () => root.render(<Collections />));
    await click("Yeni liste");
    expect(button("Liste oluştur").disabled).toBe(true);
    type("  Klasikler ");
    await click("Liste oluştur");
    expect(el.querySelector("article h3")?.textContent).toBe("Klasikler");
    expect(el.querySelector("article")?.textContent).toContain("Gizli");
    await click("Yeni liste");
    type("KLASİKLER");
    expect(button("Liste oluştur").disabled).toBe(true);
    expect(document.querySelector('[role="alert"]')).toBeTruthy();
    type("Korku");
    await click("İptal");
    expect(el.querySelectorAll("article")).toHaveLength(1);
  } finally {
    act(() => root.unmount());
    el.remove();
    localStorage.removeItem("cinelog-v1:lists-test");
    vi.unstubAllGlobals();
  }
});

it("recognises favourites after catalogue resolution, reopening and cloud fallback", async () => {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const key = "cinelog-v1:lists-test";
  const film = { ref: "tmdb-155", title: "The Dark Knight", year: 2008, posterUrl: null };
  const saved = { ...film, ref: "abababab-abab-4bab-abab-abababababab" };
  const show = async (stage: number) => {
    await act(async () =>
      root.render(
        <FilmActions
          key={stage}
          film={stage < 2 ? film : { ...saved, tmdbRef: film.ref }}
          onOpenChange={() => {}}
          resolve={async () => saved.ref}
          sharedFavorites={stage === 2 ? [saved] : []}
        />,
      ),
    );
    await act(async () => el.querySelector("button")!.click());
  };
  const favorite = () =>
    document.querySelector<HTMLButtonElement>('[role="dialog"] button[aria-pressed]')!;
  try {
    await show(0);
    expect(favorite().getAttribute("aria-pressed")).toBe("false");
    await act(async () => favorite().click());
    expect(favorite().textContent).toContain("Favorilerden çıkar");
    await show(1);
    expect(favorite().getAttribute("aria-pressed")).toBe("true");
    await act(async () => favorite().click());
    expect(JSON.parse(localStorage.getItem(key)!).favorites).toEqual([]);
    localStorage.removeItem(key);
    await show(2);
    expect(favorite().textContent).toContain("Favorilerden çıkar");
    await act(async () => favorite().click());
    expect(favorite().textContent).toContain("Favorilere ekle");
    expect(JSON.parse(localStorage.getItem(key)!).favorites).toEqual([]);
  } finally {
    act(() => root.unmount());
    el.remove();
    localStorage.removeItem(key);
  }
});
it("keeps a private copy and does not overwrite a public list of the same name", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.createElement("div");
  const root = createRoot(el);
  const key = "cinelog-v1:lists-test";
  const list = {
    name: "Klasikler",
    films: [{ ref: "tmdb-1", title: "Test", year: 2001, posterUrl: null }],
  };
  localStorage.setItem(
    key,
    JSON.stringify({
      lists: [{ name: list.name, films: [] }],
      showcase: { chosen: ["list:Klasikler"], key: "abc" },
    }),
  );
  try {
    await act(async () => root.render(<SaveList list={list} author="author" />));
    await act(async () => el.querySelector("button")!.click());
    const state = JSON.parse(localStorage.getItem(key)!);
    expect(state.lists).toEqual([
      { ...list, name: "Klasikler · @author" },
      { name: list.name, films: [] },
    ]);
    expect(state.showcase.chosen).toEqual(["list:Klasikler"]);
    expect(el.querySelector("button")?.disabled).toBe(true);
  } finally {
    act(() => root.unmount());
    localStorage.removeItem(key);
    vi.unstubAllGlobals();
  }
});
it("copies into a private list even when a public list has matching films and a case-insensitively matching name", async () => {
  const el = document.createElement("div");
  const root = createRoot(el);
  const key = "cinelog-v1:lists-test";
  const list = {
    name: "Klasikler",
    films: [{ ref: "tmdb-9", title: "Test", year: 2000, posterUrl: null }],
  };
  localStorage.setItem(
    key,
    JSON.stringify({
      lists: [{ ...list, name: "KLASİKLER" }],
      showcase: { chosen: ["list:KLASİKLER"], key: "abc" },
    }),
  );
  try {
    await act(async () => root.render(<SaveList list={list} author="author" />));
    expect(el.querySelector("button")?.disabled).toBe(false);
    await act(async () => el.querySelector("button")!.click());
    const state = JSON.parse(localStorage.getItem(key)!);
    expect(state.lists.map((l: { name: string }) => l.name)).toEqual([
      "Klasikler · @author",
      "KLASİKLER",
    ]);
    expect(state.showcase.chosen).toEqual(["list:KLASİKLER"]);
    expect(el.querySelector("button")?.disabled).toBe(true);
  } finally {
    act(() => root.unmount());
    localStorage.removeItem(key);
  }
});
