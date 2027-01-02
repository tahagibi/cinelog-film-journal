import { PrivacyLink } from "@/components/privacy-link";
import { useEffect, useState } from "react";
import { useOwner } from "@/hooks/use-owner";
import { Link } from "@tanstack/react-router";
import { ShieldCheck, Send, MessageSquarePlus, Bug } from "lucide-react";
import { community } from "@/lib/community";

import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
export function ActivityPing() {
  useEffect(() => {
    let last = 0;
    function ping() {
      if (document.visibilityState !== "visible" || Date.now() - last < 40000) return;
      last = Date.now();
      void community("cl_ping", undefined).catch(() => {});
    }
    ping();
    const timer = setInterval(ping, 55000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
    };
  }, []);
  return null;
}
export function ConsoleLink() {
  const owner = useOwner();
  const tr = useLang().lang === "tr";
  if (!owner.data) return null;
  return (
    <Link
      to="/admin"
      className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 font-medium text-sm hover:border-primary"
    >
      <ShieldCheck className="size-5 text-primary" />
      {tr ? "Yönetim paneli" : "Admin dashboard"}
      <span className="ml-auto">→</span>
    </Link>
  );
}
export function FeedbackBox() {
  const tr = useLang().lang === "tr";
  const [kind, setKind] = useState("feedback"),
    [body, setBody] = useState(""),
    [status, setStatus] = useState("");
  const busy = status === "sending";
  const limit = kind === "kvkk" ? 1993 : 2000;
  return (
    <form
      className="space-y-3 border-t pt-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || body.trim().length < 5 || body.length > limit) return;
        setStatus("sending");
        try {
          await community("cl_feedback", {
            category_in: kind === "kvkk" ? "feedback" : kind,
            body_in: (kind === "kvkk" ? "[KVKK] " : "") + body.trim(),
          });
          setBody("");
          setStatus("sent");
        } catch (err) {
          setStatus(err instanceof Error && err.message === "limit" ? "limit" : "error");
        }
      }}
    >
      <div className="flex flex-wrap gap-2">
        {["feedback", "bug", "kvkk"].map((k, i) => (
          <Button
            key={k}
            type="button"
            size="sm"
            disabled={busy}
            aria-pressed={kind === k}
            variant={kind === k ? "default" : "outline"}
            onClick={() => {
              setKind(k);
              setStatus("");
            }}
          >
            {i === 1 ? <Bug /> : <MessageSquarePlus />}
            {
              (tr
                ? ["Geri bildirim", "Hata bildir", "KVKK"]
                : ["Feedback", "Report a bug", "KVKK"])[i]
            }
          </Button>
        ))}
      </div>
      <PrivacyLink area="feedback" />
      <Textarea
        aria-label={tr ? "Mesajın" : "Your message"}
        value={body}
        disabled={busy}
        maxLength={limit}
        required
        minLength={5}
        placeholder={
          kind === "kvkk"
            ? tr
              ? "Hangi verin hakkında ne talep ediyorsun? Kimlik numarası veya belge ekleme."
              : "What data does your request concern? Omit ID numbers and documents."
            : kind === "bug"
              ? tr
                ? "Ne yaparken hangi sorunla karşılaştın?"
                : "What happened and how can we reproduce it?"
              : tr
                ? "CineLog’da neyi iyileştirebiliriz?"
                : "How can we improve CineLog?"
        }
        onChange={(e) => {
          setBody(e.target.value);
          setStatus("");
        }}
      />
      <p className="text-xs text-muted-foreground">
        {tr
          ? "Mesajını ve kullanıcı adını yalnızca yönetici görür. Şifre veya özel bilgi paylaşma."
          : "Only the admin sees your message and username. Omit personal data and passwords."}
      </p>
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          {body.length} / {limit}
        </span>
        <Button disabled={busy || body.trim().length < 5 || body.length > limit}>
          <Send />
          {busy ? "…" : tr ? "Gönder" : "Send"}
        </Button>
      </div>
      <div role="status">
        {status === "sent"
          ? tr
            ? "Mesajın yönetime ulaştı. Teşekkürler!"
            : "Message received. Thank you!"
          : status === "limit"
            ? tr
              ? "Saatlik sınıra ulaştın. Daha sonra tekrar dene."
              : "Hourly limit reached. Try again later."
            : status === "error"
              ? tr
                ? "Gönderilemedi. Tekrar dene."
                : "Could not send. Retry."
              : null}
      </div>
    </form>
  );
}
