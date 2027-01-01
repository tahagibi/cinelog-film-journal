import { useLang } from "@/lib/i18n";
import { Brand } from "./brand";

// Reuse the landing artwork without waiting on a film query or a signed-in session.
const posters = [
  "qJ2tW6WMUDux911r6m7haRef0WH",
  "oYuLEt3zVCKq57qu2F8dT7NIa6f",
  "9xjZS2rlVxm8SFx8kPC3aIGCOYQ",
];

export function CineLoading({
  compact = false,
  inline = false,
}: {
  compact?: boolean;
  inline?: boolean;
}) {
  const { lang } = useLang();
  return (
    <div
      className={"cine-wait " + (compact ? "cine-small" : inline ? "cine-panel" : "cine-screen")}
      role="status"
      aria-busy="true"
    >
      <div className="cine-stack" aria-hidden="true">
        {posters.map((id) => (
          <span
            key={id}
            style={{
              backgroundImage:
                'url("https://image.tmdb.org/t/p/w185/' + id + '.jpg"), var(--cine-art)',
            }}
          />
        ))}
      </div>
      <Brand />
      {!compact && !inline && (
        <button className="cine-retry" type="button" onClick={() => window.location.reload()}>
          {lang === "tr" ? "Yenile" : "Reload"}
        </button>
      )}
      <div className="cine-progress" aria-hidden="true" />
      <span className="sr-only">{lang === "tr" ? "Yükleniyor" : "Loading"}</span>
    </div>
  );
}
