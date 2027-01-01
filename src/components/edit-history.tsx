import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { useLang } from "@/lib/i18n";
import { displayDate } from "@/lib/display-date";
import { previousVersions } from "@/lib/text-posts.functions";
export function EditHistory({ id, close }: { id: string; close: () => void }) {
  const tr = useLang().lang === "tr";
  const fetch = useServerFn(previousVersions);
  const history = useQuery({
    queryKey: ["private-history", id],
    queryFn: () => fetch({ data: id }),
    gcTime: 0,
    retry: 1,
  });
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent
        data-card-control
        className="max-h-[82dvh] overflow-y-auto sm:max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogTitle>{tr ? "Düzenleme geçmişi" : "Edit history"}</DialogTitle>
        <DialogDescription>
          {tr
            ? "Yalnızca sen görebilirsin. En son 5 eski sürüm gösterilir. Fotoğraflar saklanmaz."
            : "Only you can see up to five previous versions. Photos are not retained."}
        </DialogDescription>
        {history.isPending ? (
          <p>{tr ? "Yükleniyor…" : "Loading…"}</p>
        ) : history.isError ? (
          <button onClick={() => void history.refetch()}>{tr ? "Tekrar dene" : "Retry"}</button>
        ) : history.data.length === 0 ? (
          <p>{tr ? "Kayıtlı eski sürüm yok." : "No previous versions saved."}</p>
        ) : (
          history.data.map((v, i) => (
            <article
              key={i}
              className="space-y-2 rounded-2xl border bg-muted/40 p-4 text-sm [overflow-wrap:anywhere]"
            >
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                <time>{displayDate(v.changed, tr, "stamp")}</time>
                {v.spoiler && <span>Spoiler</span>}
                {v.rating != null && <span className="text-gold">★ {v.rating}</span>}
              </div>
              <p className="whitespace-pre-wrap">{v.body}</p>
              {v.poll?.map((label, j) => (
                <div className="rounded-lg border p-2" key={j}>
                  {label}
                </div>
              ))}
              {!!v.photos && (
                <p>
                  {v.photos} {tr ? "fotoğraf" : "photo(s)"}
                </p>
              )}
              {v.audience && (
                <p className="text-xs text-muted-foreground">
                  {v.audience === "everyone"
                    ? tr
                      ? "Herkes yanıtlayabilir"
                      : "Everyone can reply"
                    : v.audience === "following"
                      ? tr
                        ? "Takip ettiklerim yanıtlayabilir"
                        : "People I follow can reply"
                      : tr
                        ? "Yanıtlar kapalı"
                        : "Replies off"}
                </p>
              )}
            </article>
          ))
        )}
      </DialogContent>
    </Dialog>
  );
}
