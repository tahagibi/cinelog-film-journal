import { useState, useEffect, useRef } from "react";
import { useLang } from "@/lib/i18n";
import { useLibrary } from "@/hooks/use-library";
import { Button } from "./ui/button";
export function AccountExport({ owner }: { owner: string }) {
  const { prefs } = useLibrary();
  const tr = useLang().lang === "tr";
  const run = useRef(0);
  const [state, set] = useState<"idle" | "busy" | "error" | "ready">("idle");
  useEffect(
    () => () => {
      run.current++;
    },
    [owner],
  );
  async function start() {
    const id = ++run.current;
    const active = () => run.current === id;
    set("busy");
    try {
      const { accountExport, downloadAccount } = await import("@/lib/account-export");
      const data = await accountExport(owner, prefs, active);
      if (active()) {
        downloadAccount(data);
        set("ready");
      }
    } catch {
      if (active()) set("error");
    }
  }
  return (
    <section className="rounded-xl border bg-card p-5 text-sm space-y-3">
      <h3 className="font-display text-xl">
        {tr ? "Hesap verilerini dışa aktar" : "Export account data"}
      </h3>
      <p>
        {tr
          ? "Profil, e-posta, filmler, notlar, listeler, incelemeler, inceleme yorumları, beğeniler, takipler, engeller, gönderiler, açık sohbetlerde gönderdiğin mesaj metinleri, hatırlatıcılar, bu cihazdaki bildirim kayıtları ve tercihler JSON dosyasına kaydedilir."
          : "Download a JSON file with your profile, email, films, notes, lists, reviews, review comments, likes, follows, blocks, posts, sent texts in active chats, reminders, local notification records and preferences."}
      </p>
      <p className="text-muted-foreground">
        {tr
          ? "Dosya özel bilgiler içerir. Güvenli bir yerde sakla. Mesaj ve gönderi görselleri, başkalarının mesajları ve silinmiş içerikler dahil değildir. Geri yüklemek için aşağıdaki yedeği kullan."
          : "Keep this private file safe. Post and chat attachments, other people’s messages and deleted content are excluded. Use the separate backup below for restoration."}
      </p>
      {state === "busy" ? (
        <Button
          variant="outline"
          onClick={() => {
            run.current++;
            set("idle");
          }}
        >
          {tr ? "Hazırlanıyor · İptal et" : "Preparing · Cancel"}
        </Button>
      ) : (
        <Button onClick={() => void start()}>
          {tr ? "Hesap verilerimi indir" : "Download my account data"}
        </Button>
      )}
      {state === "error" && (
        <p role="alert">
          {tr
            ? "Veriler tamamlanamadı. Eksik dosya indirilmedi. Bağlantını kontrol edip tekrar dene."
            : "Could not finish. No partial file was downloaded. Check your connection and retry."}
        </p>
      )}
      {state === "ready" && (
        <p role="status">
          {tr ? "Dosya hazır. İndirmelerini kontrol et." : "File ready. Check your downloads."}
        </p>
      )}
    </section>
  );
}
