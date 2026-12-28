import { Poster } from "@/components/poster";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import { TitleContext } from "@/hooks/use-film-names";
import { FilmName } from "@/components/film-name";
it("shows both titles and restores the stored name for an unlinked film", async () => {
  const node = document.createElement("div");
  const root = createRoot(node);
  const load = vi.fn(async () => ({
    primary: "Inception",
    secondary: "Başlangıç",
    posterUrl: null,
  }));
  const render = (id?: string) =>
    act(async () => {
      root.render(
        <TitleContext.Provider value={load}>
          <FilmName filmRef={id} title="Başlangıç" />
        </TitleContext.Provider>,
      );
    });
  await render("tmdb-27205");
  expect(node.querySelector("span")?.firstChild?.textContent).toBe("Inception");
  expect(node.querySelector("span span")?.textContent).toBe("Başlangıç");
  await render();
  expect(node.textContent).toBe("Başlangıç");
  expect(load).toHaveBeenCalledTimes(1);
  act(() => root.unmount());
});
it("prefers the standard poster over a saved localized image and keeps a fallback", async () => {
  const node = document.createElement("div");
  const root = createRoot(node);
  const load = async (id: string) => ({
    primary: "The Dark Knight",
    secondary: "Kara Şövalye",
    posterUrl: id === "tmdb-155" ? "/standard.jpg" : null,
  });
  const render = (id: string) =>
    act(async () => {
      root.render(
        <TitleContext.Provider value={load}>
          <Poster filmRef={id} src="/saved.jpg" title="Kara Şövalye" />
        </TitleContext.Provider>,
      );
    });
  await render("tmdb-155");
  expect(node.querySelector("img")?.getAttribute("src")).toBe("/standard.jpg");
  await render("tmdb-1");
  expect(node.querySelector("img")?.getAttribute("src")).toBe("/saved.jpg");
  act(() => root.unmount());
});
