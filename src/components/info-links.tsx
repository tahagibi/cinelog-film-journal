import { useLang } from "@/lib/i18n";
import { ExternalLink } from "lucide-react";
import { titles, type InfoKey } from "@/lib/info-titles";
export function InfoLinks({
  current,
  separate = false,
}: {
  current?: InfoKey;
  separate?: boolean;
}) {
  const { lang, t } = useLang();
  return (
    <nav
      aria-label={lang === "tr" ? "CineLog hakkında" : "About CineLog"}
      className="flex flex-wrap gap-x-4 gap-y-1 text-sm"
    >
      {Object.entries(titles).map(([key, title]) => (
        <a
          key={key}
          href={"/" + key}
          target={separate ? "_blank" : undefined}
          rel={separate ? "noopener noreferrer" : undefined}
          aria-current={current === key ? "page" : undefined}
          className="inline-flex min-h-10 items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:underline aria-[current=page]:decoration-primary aria-[current=page]:decoration-2"
        >
          {t(title)}
          {separate && (
            <>
              <ExternalLink className="size-3" aria-hidden />
              <span className="sr-only">{lang === "tr" ? " (yeni sekme)" : " (new tab)"}</span>
            </>
          )}
        </a>
      ))}
    </nav>
  );
}
