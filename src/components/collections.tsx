import { ListVisibility } from "./showcase";
import { closeMatch } from "@/lib/journal";
import { useState } from "react";
import { toast } from "sonner";
import { useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import type { FilmLite } from "@/lib/types";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Shelf } from "./journal";

export function FilmActions({ film, resolve }: { film: FilmLite; resolve: () => Promise<string> }) {
  const { prefs, update } = useLibrary();
  const { lang } = useLang();
  const tr = lang === "tr";
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState(film.ref);
  const fav = prefs.favorites.some((f) => f.ref === ref);
  async function add(list?: string) {
    setBusy(true);
    try {
      const id = await resolve();
      setRef(id);
      const item = { ref: id, title: film.title, posterUrl: film.posterUrl, year: film.year };
      function toggle(arr: FilmLite[]) {
        return arr.some((f) => f.ref === id) ? arr.filter((f) => f.ref !== id) : [...arr, item];
      }
      if (list) {
        const existing = prefs.lists.find((l) => l.name === list);
        if (
          existing &&
          prefs.showcase?.chosen.includes("list:" + list) &&
          existing.films.length >= 200 &&
          !existing.films.some((f) => f.ref === id)
        ) {
          toast.error(
            tr
              ? "Paylaşılan listelerde en fazla 200 film olabilir."
              : "Shared lists can hold up to 200 films.",
          );
          return;
        }
        const lists = prefs.lists.some((l) => l.name === list)
          ? prefs.lists.map((l) => (l.name === list ? { ...l, films: toggle(l.films) } : l))
          : [...prefs.lists, { name: list, films: [item] }];
        if (update({ lists })) setName("");
      } else {
        const favorites = toggle(prefs.favorites);
        if (favorites.length > 4) {
          toast.error(tr ? "En fazla 4 favori seçebilirsin." : "Choose up to four favourites.");
          return;
        }
        update({ favorites });
      }
    } catch {
      toast.error(tr ? "Film kaydedilemedi." : "Could not save film.");
    } finally {
      setBusy(false);
    }
  }
  async function share() {
    const url = location.origin + "/film/" + encodeURIComponent(film.ref);
    try {
      if (navigator.share) await navigator.share({ title: film.title, text: film.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success(tr ? "Bağlantı kopyalandı" : "Link copied");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        window.prompt(tr ? "Bağlantıyı kopyala" : "Copy link", url);
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline">{tr ? "Listeler ve favoriler" : "Lists & favourites"}</Button>
        </DialogTrigger>
        <DialogContent aria-describedby={undefined} className="max-h-[85dvh] overflow-auto">
          <DialogTitle>{film.title}</DialogTitle>
          <p className="text-xs text-muted-foreground">
            {tr
              ? "Favorilerin profilinde görünür. Yeni listeler gizlidir."
              : "Favourites appear on your profile. New lists are private."}
          </p>
          <Button disabled={busy} variant={fav ? "default" : "outline"} onClick={() => void add()}>
            {fav ? "♥" : "♡"} {tr ? "Favoriler" : "Favourites"} · {prefs.favorites.length}/4
          </Button>
          {prefs.lists.map((l) => (
            <Button
              disabled={busy}
              key={l.name}
              variant="secondary"
              onClick={() => void add(l.name)}
            >
              {l.films.some((f) => f.ref === ref) ? "✓" : "+"} {l.name}{" "}
              {prefs.showcase?.chosen.includes("list:" + l.name)
                ? tr
                  ? " · Açık"
                  : " · Public"
                : ""}
            </Button>
          ))}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) void add(name.trim());
            }}
          >
            <Input
              required
              maxLength={36}
              aria-label={tr ? "Liste adı" : "List name"}
              placeholder={tr ? "Yeni özel liste" : "New private list"}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button
              disabled={busy || !name.trim() || prefs.lists.some((l) => l.name === name.trim())}
            >
              {tr ? "Oluştur ve ekle" : "Create & add"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Button variant="outline" onClick={() => void share()}>
        {tr ? "Paylaş" : "Share"}
      </Button>
    </div>
  );
}
export function Collections() {
  const { prefs, update } = useLibrary();
  const tr = useLang().lang === "tr";
  const [title, setTitle] = useState("");
  const [editing, setEditing] = useState("");
  const [search, setSearch] = useState("");
  const lists = prefs.lists.filter(
    (l) =>
      !search.trim() ||
      closeMatch(l.name, search.trim()) ||
      l.films.some((f) => closeMatch(f.title, search.trim())),
  );
  function move(name: string, index: number, delta: number) {
    update((current) => ({
      lists: current.lists.map((l) => {
        if (l.name !== name) return l;
        const films = l.films.slice();
        const dest = index + delta;
        if (!films[index] || !films[dest]) return l;
        [films[index], films[dest]] = [films[dest]!, films[index]!];
        return { ...l, films };
      }),
    }));
  }

  const valid =
    title.trim() &&
    !prefs.lists.some((l) => l.name.toLocaleLowerCase() === title.trim().toLocaleLowerCase());
  return (
    <section>
      <h2 className="font-display text-xl">{tr ? "Listelerim" : "My lists"}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {tr
          ? "Yeni listeler gizlidir. Görünürlüğü değiştirmek için listenin yanındaki düğmeye dokun. Gizli hesaplarda açık listeleri yalnızca onaylı takipçiler görür."
          : "New lists are private. Tap the button beside a list to change its visibility. Only approved followers see public lists on private accounts."}
      </p>
      <form
        className="my-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          const name = title.trim();
          if (
            update(
              {
                lists: editing
                  ? prefs.lists.map((l) => (l.name === editing ? { ...l, name } : l))
                  : [...prefs.lists, { name, films: [] }],
              },
              editing ? { from: editing, to: name } : undefined,
            )
          ) {
            setTitle("");
            setEditing("");
          }
        }}
      >
        <Input
          required
          className="min-w-32 flex-1"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={36}
          placeholder={tr ? "Liste adı" : "List name"}
          aria-label={tr ? "Liste adı" : "List name"}
        />
        <Button disabled={!valid}>
          {editing ? (tr ? "Yeniden adlandır" : "Rename") : tr ? "Liste oluştur" : "Create list"}
        </Button>
        {editing && (
          <Button
            variant="outline"
            type="button"
            onClick={() => {
              setEditing("");
              setTitle("");
            }}
          >
            {tr ? "İptal" : "Cancel"}
          </Button>
        )}
      </form>
      {prefs.lists.length > 0 && (
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label={tr ? "Listelerde ara" : "Search lists"}
          placeholder={tr ? "Liste veya film adı ara" : "Find a list or film"}
        />
      )}
      {!lists.length && search.trim() && (
        <p className="mt-2 text-muted-foreground">{tr ? "Liste bulunamadı" : "No lists found"}</p>
      )}
      {lists.map((l) => (
        <div className="border-b py-4" key={l.name}>
          <div className="flex items-center justify-between gap-3 mb-2">
            <h3 className="min-w-0 break-words font-medium">
              {l.name} · {l.films.length}
            </h3>
            <ListVisibility name={l.name} />
          </div>
          <Shelf title="" items={l.films} />
          <Button
            variant="ghost"
            onClick={() => {
              setEditing(l.name);
              setTitle(l.name);
            }}
          >
            {tr ? "Adı değiştir" : "Rename"}
          </Button>
          {!!l.films.length && (
            <Button
              variant="ghost"
              onClick={async () => {
                const text = [
                  l.name,
                  ...l.films.map(
                    (film, i) =>
                      i + 1 + ". " + film.title + (film.year ? " (" + film.year + ")" : ""),
                  ),
                ].join("\n");
                try {
                  await navigator.clipboard.writeText(text);
                  toast.success(tr ? "Liste kopyalandı" : "List copied");
                } catch {
                  window.prompt(tr ? "Listeyi kopyala" : "Copy list", text);
                }
              }}
            >
              {tr ? "Metin olarak kopyala" : "Copy as text"}
            </Button>
          )}
          <details className="my-2">
            <summary className="cursor-pointer text-sm">
              {tr ? "Filmleri düzenle" : "Edit films"}
            </summary>
            {l.films.map((f, index) => (
              <div key={f.ref} className="flex flex-wrap items-center gap-1 py-1 text-sm">
                <span className="min-w-20 flex-1 break-words">{f.title}</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!index}
                  aria-label={f.title + (tr ? " yukarı taşı" : " move up")}
                  onClick={() => move(l.name, index, -1)}
                >
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={index === l.films.length - 1}
                  aria-label={f.title + (tr ? " aşağı taşı" : " move down")}
                  onClick={() => move(l.name, index, 1)}
                >
                  ↓
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (
                      update({
                        lists: prefs.lists.map((a) =>
                          a === l ? { ...l, films: l.films.filter((x) => x.ref !== f.ref) } : a,
                        ),
                      })
                    )
                      toast(tr ? "Film kaldırıldı" : "Removed film", {
                        action: {
                          label: tr ? "Geri al" : "Undo",
                          onClick: () => {
                            update((current) => ({
                              lists: current.lists.map((item) =>
                                item.name !== l.name || item.films.some((old) => old.ref === f.ref)
                                  ? item
                                  : { ...item, films: [...item.films, f] },
                              ),
                            }));
                          },
                        },
                      });
                  }}
                >
                  {tr ? "Kaldır" : "Remove"}
                </Button>
              </div>
            ))}
          </details>
          <Button
            variant="outline"
            onClick={() => {
              if (confirm(tr ? "Liste silinsin mi?" : "Delete list?")) {
                if (update({ lists: prefs.lists.filter((item) => item !== l) }))
                  toast(tr ? "Liste silindi" : "List deleted", {
                    action: {
                      label: tr ? "Geri al" : "Undo",
                      onClick: () => {
                        update((current) => ({
                          lists: current.lists.some((v) => v.name === l.name)
                            ? current.lists
                            : [...current.lists, l],
                        }));
                      },
                    },
                  });
                if (editing === l.name) {
                  setEditing("");
                  setTitle("");
                }
              }
            }}
          >
            {tr ? "Listeyi sil" : "Delete list"}
          </Button>
        </div>
      ))}
    </section>
  );
}
