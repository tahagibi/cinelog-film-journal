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
              ? "Bu tarayıcıda, hesabına özel saklanır."
              : "Private to your account in this browser."}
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
              {l.films.some((f) => f.ref === ref) ? "✓" : "+"} {l.name}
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
  const valid =
    title.trim() &&
    !prefs.lists.some((l) => l.name.toLocaleLowerCase() === title.trim().toLocaleLowerCase());
  return (
    <section>
      <h2 className="font-display text-xl">{tr ? "Özel listelerim" : "My private lists"}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {tr
          ? "Film sayfasından liste oluşturabilirsin. Listeler bu tarayıcıda saklanır."
          : "Create lists on a film page. Lists are stored in this browser."}
      </p>
      <form
        className="my-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          const name = title.trim();
          if (
            update({
              lists: editing
                ? prefs.lists.map((l) => (l.name === editing ? { ...l, name } : l))
                : [...prefs.lists, { name, films: [] }],
            })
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
      {prefs.lists.map((l) => (
        <div className="border-b py-4" key={l.name}>
          <h3 className="font-medium">
            {l.name} · {l.films.length}
          </h3>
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
          <details className="my-2">
            <summary className="cursor-pointer text-sm">
              {tr ? "Filmleri düzenle" : "Edit films"}
            </summary>
            {l.films.map((f) => (
              <div key={f.ref} className="flex justify-between gap-2 py-1 text-sm">
                {f.title}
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
                update({ lists: prefs.lists.filter((item) => item !== l) });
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
