import { QuickAdd } from "./picks";
import { useEntryState } from "@/hooks/use-entry-state";
import { FilmName } from "@/components/film-name";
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
import { Poster } from "./poster";
import { Link } from "@tanstack/react-router";
import {
  Plus,
  ListVideo,
  Search,
  Lock,
  Ellipsis,
  Pencil,
  Copy,
  Trash2,
  ListOrdered,
  ArrowUp,
  ArrowDown,
  X,
  Film,
  Check,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "./ui/dropdown-menu";

export function FilmActions({
  film,
  resolve,
  onOpenChange,
  sharedFavorites = [],
  loading = false,
  retry,
}: {
  film: FilmLite;
  resolve: () => Promise<string>;
  onOpenChange: (open: boolean) => void;
  sharedFavorites?: FilmLite[];
  loading?: boolean;
  retry?: (() => void) | undefined;
}) {
  const { prefs, update } = useLibrary();
  const { lang } = useLang();
  const tr = lang === "tr";
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [resolved, setRef] = useState<string>();
  const tmdbRef = film.tmdbRef ?? (film.ref.startsWith("tmdb-") ? film.ref : undefined);
  const matches = (f: FilmLite) =>
    f.ref === film.ref ||
    f.ref === resolved ||
    (!!tmdbRef && (f.ref === tmdbRef || f.tmdbRef === tmdbRef));
  const currentFavorites =
    prefs.favorites.length || prefs.profileFields?.includes("favorites")
      ? prefs.favorites
      : sharedFavorites;
  const fav = currentFavorites.some(matches);
  async function add(list?: string) {
    setBusy(true);
    try {
      const id = await resolve();
      setRef(id);
      const item = {
        ref: id,
        ...(tmdbRef ? { tmdbRef } : {}),
        title: film.title,
        posterUrl: film.posterUrl,
        year: film.year,
      };
      function toggle(arr: FilmLite[]) {
        const remaining = arr.filter((f) => f.ref !== id && !matches(f));
        return remaining.length === arr.length ? [...arr, item] : remaining;
      }
      if (list) {
        const existing = prefs.lists.find((l) => l.name === list);
        if (
          existing &&
          prefs.showcase?.chosen.includes("list:" + list) &&
          existing.films.length >= 200 &&
          !existing.films.some((f) => f.ref === id || matches(f))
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
        const favorites = toggle(currentFavorites);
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
      <Dialog onOpenChange={onOpenChange}>
        <DialogTrigger asChild>
          <Button variant="outline">{tr ? "Listeler ve favoriler" : "Lists & favourites"}</Button>
        </DialogTrigger>
        <DialogContent aria-describedby={undefined} className="max-h-[85dvh] overflow-auto">
          <DialogTitle>
            <FilmName filmRef={film.ref} title={film.title} />
          </DialogTitle>
          <p className="text-xs text-muted-foreground">
            {tr
              ? "Favorilerin profilinde görünür. Yeni listeler gizlidir."
              : "Favourites appear on your profile. New lists are private."}
          </p>
          {retry ? (
            <Button variant="outline" disabled={loading} onClick={retry}>
              {tr ? "Favoriler yüklenemedi · Tekrar dene" : "Favourites unavailable · Retry"}
            </Button>
          ) : (
            <Button
              disabled={busy || loading}
              aria-pressed={fav}
              variant={fav ? "default" : "outline"}
              onClick={() => void add()}
            >
              {loading ? (
                tr ? (
                  "Favoriler yükleniyor…"
                ) : (
                  "Loading favourites…"
                )
              ) : (
                <>
                  {fav ? "♥" : "♡"}{" "}
                  {fav
                    ? tr
                      ? "Favorilerden çıkar"
                      : "Remove from favourites"
                    : tr
                      ? "Favorilere ekle"
                      : "Add to favourites"}{" "}
                  · {currentFavorites.length}/4
                </>
              )}
            </Button>
          )}
          {prefs.lists.map((l) => (
            <Button
              disabled={busy}
              key={l.name}
              variant="secondary"
              onClick={() => void add(l.name)}
            >
              {l.films.some(matches) ? "✓" : "+"} {l.name}{" "}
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
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState("");
  const [sorting, setSorting] = useEntryState("collections.sorting", "");
  const [search, setSearch] = useEntryState("collections.search", "");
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

  const duplicate = prefs.lists.some(
    (l) =>
      l.name !== editing &&
      l.name.toLocaleLowerCase(tr ? "tr" : "en") ===
        title.trim().toLocaleLowerCase(tr ? "tr" : "en"),
  );
  const valid = !!title.trim() && title.trim() !== editing && !duplicate;
  function openEditor(name = "") {
    setTitle(name);
    setEditing(name);
  }
  function removeList() {
    const l = prefs.lists.find((v) => v.name === deleting);
    if (!l) return;
    if (update({ lists: prefs.lists.filter((v) => v !== l) })) {
      setDeleting("");
      setSorting("");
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
    }
  }
  async function copyList(l: (typeof lists)[number]) {
    const text = [
      l.name,
      ...l.films.map(
        (film, i) => i + 1 + ". " + film.title + (film.year ? " (" + film.year + ")" : ""),
      ),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success(tr ? "Liste kopyalandı" : "List copied");
    } catch {
      window.prompt(tr ? "Listeyi kopyala" : "Copy list", text);
    }
  }
  const modal =
    "w-[calc(100%-2rem)] max-w-md rounded-2xl sm:rounded-2xl border-border bg-card p-5 sm:p-6";
  return (
    <section className="min-w-0 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-2xl font-semibold">{tr ? "Listelerim" : "My lists"}</h2>
          <span className="rounded-full border bg-card px-2 py-0.5 text-xs text-muted-foreground">
            {prefs.lists.length}
          </span>
        </div>
        <Button className="rounded-full px-4" onClick={() => openEditor()}>
          <Plus />
          {tr ? "Yeni liste" : "New list"}
        </Button>
      </div>
      {prefs.lists.length > 0 && (
        <div className="relative">
          <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 rounded-full bg-card pl-10 pr-4"
            aria-label={tr ? "Listelerde ara" : "Search lists"}
            placeholder={tr ? "Liste veya film adı ara" : "Search lists or films"}
          />
        </div>
      )}
      {!lists.length && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed bg-card/60 p-8 text-center">
          <ListVideo className="mb-2 size-8 text-muted-foreground" />
          <h3 className="font-display text-xl">
            {search.trim()
              ? tr
                ? "Liste bulunamadı"
                : "No lists found"
              : tr
                ? "İlk listeni oluştur"
                : "Create your first list"}
          </h3>
          {search.trim() ? (
            <Button variant="ghost" onClick={() => setSearch("")}>
              {tr ? "Aramayı temizle" : "Clear search"}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              {tr
                ? "Bir tema seç, sevdiğin filmleri bir araya getir."
                : "Pick a theme and bring your favourite films together."}
            </p>
          )}
        </div>
      )}
      <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {lists.map((l) => (
          <article key={l.name} className="min-w-0 overflow-hidden rounded-2xl border bg-card">
            <header className="flex items-center gap-2 p-4">
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-display text-xl font-semibold leading-tight">
                  {l.name}
                </h3>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Film className="size-3.5" />
                  {l.films.length} {tr || l.films.length === 1 ? "film" : "films"}
                </p>
              </div>
              <ListVisibility name={l.name} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="shrink-0 rounded-full"
                    aria-label={l.name + (tr ? " liste seçenekleri" : " list options")}
                  >
                    <Ellipsis />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="min-w-48 rounded-xl p-1.5 [&_[role=menuitem]]:cursor-pointer [&_[role=menuitem]]:gap-2 [&_[role=menuitem]]:rounded-lg [&_[role=menuitem]]:py-2.5 [&_svg]:size-4"
                >
                  <DropdownMenuItem onSelect={() => openEditor(l.name)}>
                    <Pencil />
                    {tr ? "Adı değiştir" : "Rename"}
                  </DropdownMenuItem>
                  {!!l.films.length && (
                    <>
                      <DropdownMenuItem
                        onSelect={() => setSorting(sorting === l.name ? "" : l.name)}
                      >
                        <ListOrdered />
                        {sorting === l.name
                          ? tr
                            ? "Düzenlemeyi bitir"
                            : "Finish editing"
                          : tr
                            ? "Filmleri düzenle"
                            : "Edit films"}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void copyList(l)}>
                        <Copy />
                        {tr ? "Metin olarak kopyala" : "Copy as text"}
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onSelect={() => setDeleting(l.name)}
                  >
                    <Trash2 />
                    {tr ? "Listeyi sil" : "Delete list"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </header>
            {!l.films.length ? (
              <div className="mx-4 mb-4 rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                <ListVideo className="mx-auto mb-2 size-6" />
                {tr
                  ? "Film sayfasından “Listeler ve favoriler” ile film ekle."
                  : "Add a film via Lists & favourites on its page."}
              </div>
            ) : sorting === l.name ? (
              <div className="border-t px-4 pb-3">
                <div className="flex items-center justify-between py-2 text-sm">
                  {tr ? "Film sırası" : "Film order"}
                  <Button
                    size="sm"
                    variant="secondary"
                    className="rounded-full"
                    onClick={() => setSorting("")}
                  >
                    <Check />
                    {tr ? "Bitti" : "Done"}
                  </Button>
                </div>
                <div data-resume="sorting" className="max-h-80 divide-y overflow-y-auto">
                  {l.films.map((f, index) => (
                    <div key={f.ref} className="flex items-center gap-1 py-2 text-sm">
                      <span className="w-5 text-xs text-muted-foreground">{index + 1}</span>
                      <span className="min-w-0 flex-1 break-words">
                        <FilmName filmRef={f.ref} title={f.title} />
                      </span>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        disabled={!index}
                        aria-label={f.title + (tr ? " yukarı taşı" : " move up")}
                        onClick={() => move(l.name, index, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        disabled={index === l.films.length - 1}
                        aria-label={f.title + (tr ? " aşağı taşı" : " move down")}
                        onClick={() => move(l.name, index, 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => {
                          if (
                            update({
                              lists: prefs.lists.map((a) =>
                                a === l
                                  ? { ...l, films: l.films.filter((x) => x.ref !== f.ref) }
                                  : a,
                              ),
                            })
                          )
                            toast(tr ? "Film kaldırıldı" : "Removed film", {
                              action: {
                                label: tr ? "Geri al" : "Undo",
                                onClick: () => {
                                  update((current) => ({
                                    lists: current.lists.map((item) =>
                                      item.name !== l.name ||
                                      item.films.some((old) => old.ref === f.ref)
                                        ? item
                                        : {
                                            ...item,
                                            films: [
                                              ...item.films.slice(0, index),
                                              f,
                                              ...item.films.slice(index),
                                            ],
                                          },
                                    ),
                                  }));
                                },
                              },
                            });
                        }}
                      >
                        <X />
                        <span className="sr-only">
                          {f.title} · {tr ? "Kaldır" : "Remove"}
                        </span>
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <ul
                data-resume={"collection-" + l.name}
                className="flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 pb-4 pt-1"
              >
                {l.films.map((f) => (
                  <li key={f.ref} className="group relative w-24 shrink-0 snap-start sm:w-28">
                    <QuickAdd film={f} />
                    <Link
                      to="/film/$ref"
                      params={{ ref: f.ref }}
                      className="group block"
                      title={f.title}
                    >
                      <Poster
                        filmRef={f.ref}
                        title={f.title}
                        src={f.posterUrl}
                        className="transition-opacity group-hover:opacity-80"
                      />
                      <span className="mt-2 block truncate text-sm font-medium">
                        <FilmName filmRef={f.ref} title={f.title} />
                      </span>
                      <span className="block text-xs text-muted-foreground">{f.year}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
      {!!prefs.lists.length && (
        <p className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" />
          {tr
            ? "Gizli hesaplarda açık listeleri yalnızca onaylı takipçiler görür."
            : "Only approved followers see public lists on private accounts."}
        </p>
      )}
      <Dialog
        open={editing !== null}
        onOpenChange={(v) => {
          if (!v) setEditing(null);
        }}
      >
        <DialogContent className={modal} aria-describedby={undefined}>
          <div className="flex items-center gap-3 pr-6">
            <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
              {editing ? <Pencil /> : <ListVideo />}
            </span>
            <DialogTitle className="font-display text-2xl">
              {editing
                ? tr
                  ? "Liste adını değiştir"
                  : "Rename list"
                : tr
                  ? "Yeni liste"
                  : "New list"}
            </DialogTitle>
          </div>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!valid) return;
              const name = title.trim();
              if (
                update(
                  {
                    lists: editing
                      ? prefs.lists.map((l) => (l.name === editing ? { ...l, name } : l))
                      : [{ name, films: [] }, ...prefs.lists],
                  },
                  editing ? { from: editing, to: name } : undefined,
                )
              ) {
                setEditing(null);
                setSorting("");
                setSearch("");
              }
            }}
          >
            <label className="block space-y-2 text-sm font-medium">
              <span className="flex justify-between">
                {tr ? "Liste adı" : "List name"}
                <span className="text-xs text-muted-foreground">{title.length}/36</span>
              </span>
              <Input
                required
                maxLength={36}
                className="h-11 rounded-xl bg-background"
                placeholder={tr ? "Örn. Yağmurlu akşamlar" : "e.g. Rainy evenings"}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            {duplicate && (
              <p role="alert" className="text-sm text-destructive">
                {tr ? "Bu isimde bir listen var." : "You already have a list with this name."}
              </p>
            )}
            {!editing && (
              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <Lock className="mt-0.5 size-4 shrink-0" />
                {tr
                  ? "Yeni listen gizli olacak. Dilediğinde liste kartından paylaşabilirsin."
                  : "Your new list will be private. Share it later from its card."}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t pt-4">
              <Button
                type="button"
                variant="ghost"
                className="rounded-full"
                onClick={() => setEditing(null)}
              >
                {tr ? "İptal" : "Cancel"}
              </Button>
              <Button disabled={!valid} className="rounded-full">
                {editing ? <Check /> : <Plus />}
                {editing ? (tr ? "Kaydet" : "Save") : tr ? "Liste oluştur" : "Create list"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!deleting}
        onOpenChange={(v) => {
          if (!v) setDeleting("");
        }}
      >
        <DialogContent className={modal} aria-describedby={undefined}>
          <DialogTitle className="font-display text-xl">
            {tr ? "Liste silinsin mi?" : "Delete list?"}
          </DialogTitle>
          <p className="break-words text-sm text-muted-foreground">
            {deleting}{" "}
            {tr
              ? "listesi silinecek. Arşivindeki filmler korunacak."
              : "will be deleted. Films in your vault will stay."}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" className="rounded-full" onClick={() => setDeleting("")}>
              {tr ? "İptal" : "Cancel"}
            </Button>
            <Button variant="destructive" className="rounded-full" onClick={removeList}>
              <Trash2 />
              {tr ? "Listeyi sil" : "Delete list"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
