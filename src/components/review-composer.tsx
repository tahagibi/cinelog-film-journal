import { PrivacyLink } from "@/components/privacy-link";
import { FilmName } from "@/components/film-name";
import { EmojiPicker } from "@/components/emoji-picker";
import { Mentions } from "@/components/mentions";
import { useLang } from "@/lib/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { StarInput } from "@/components/stars";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/use-me";
import { saveReview } from "@/lib/api";

export const REVIEW_MAX = 2000;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filmRef?: string;
  filmTitle: string;
  /** Resolves the catalogue id, adding the film to the catalogue first when needed. */
  getFilmId: () => Promise<string>;
  initial?: { id: string; rating: number; body: string; containsSpoilers: boolean } | null;
  draft?: { body: string; containsSpoilers: boolean };
  defaultRating?: number | null;
  onPosted?: (reviewId: string) => void;
};

export function ReviewComposer({
  open,
  onOpenChange,
  filmRef,
  filmTitle,
  getFilmId,
  initial,
  defaultRating,
  draft,
  onPosted,
}: Props) {
  const { t } = useLang();
  const { userId } = useMe();
  const qc = useQueryClient();
  const [rating, setRating] = useState<number | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [spoilers, setSpoilers] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRating(initial?.rating ?? defaultRating ?? null);
    setBody(initial?.body ?? draft?.body ?? "");
    setSpoilers(initial?.containsSpoilers ?? draft?.containsSpoilers ?? false);
    setTried(false);
    // Only when the dialog opens: typing must not be reset by a background refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const text = body.trim();
  const problem = !rating
    ? t("Choose a star rating.")
    : !text
      ? t("Write a few words about the film.")
      : null;

  const post = useMutation({
    mutationFn: async () => {
      const filmId = await getFilmId();
      return saveReview(
        userId!,
        filmId,
        {
          rating: rating!,
          body: text,
          contains_spoilers: spoilers,
        },
        initial?.id,
      );
    },
    onSuccess: (id) => {
      void Promise.all(
        [
          "discovery",
          "audience",
          "artist",
          "reviews",
          "vault",
          "watchlist",
          "stats",
          "recs",
          "user-film",
          "films-of",
        ].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      toast.success(initial ? t("Review updated") : t("Review posted"));
      onOpenChange(false);
      onPosted?.(id);
    },
    onError: (e) => toast.error(t(e.message)),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !post.isPending && onOpenChange(o)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {initial ? t("Edit your review of") : t("Review")}{" "}
            <em>
              <FilmName filmRef={filmRef} title={filmTitle} />
            </em>
          </DialogTitle>
          <DialogDescription>
            {t("Posting logs the film as watched with this rating.")}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (!problem && userId) post.mutate();
          }}
        >
          <div>
            <Label className="mb-1 block">{t("Your rating")}</Label>
            <StarInput
              value={rating}
              onChange={setRating}
              half
              label={t("Your rating")}
              className="text-4xl"
            />
          </div>
          <div>
            <Label htmlFor="review-body" className="mb-2 block">
              {t("Your review")}
            </Label>
            <Textarea
              id="review-body"
              ref={editor}
              maxLength={REVIEW_MAX}
              value={body}
              onChange={(e) => setBody(e.target.value.slice(0, REVIEW_MAX))}
              rows={6}
              placeholder={t("What stayed with you?")}
            />
            <PrivacyLink area="review" />
            <Mentions body={body} max={REVIEW_MAX} change={setBody} />
            <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
              <EmojiPicker
                editor={editor}
                body={body}
                max={REVIEW_MAX}
                change={setBody}
                disabled={post.isPending}
              />
              {body.length}/{REVIEW_MAX}
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 rounded-md border border-border px-3 py-2.5">
            <Label htmlFor="review-spoilers" className="leading-snug">
              {t("Contains spoilers")}
              <span className="block text-xs font-normal text-muted-foreground">
                {t("Readers see it blurred until they choose to reveal it.")}
              </span>
            </Label>
            <Switch id="review-spoilers" checked={spoilers} onCheckedChange={setSpoilers} />
          </div>
          {tried && problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={post.isPending}
            >
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={post.isPending}>
              {post.isPending ? t("Posting…") : initial ? t("Save review") : t("Post review")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
