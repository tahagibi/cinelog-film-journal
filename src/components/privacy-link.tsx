import { useLang } from "@/lib/i18n";
const notes = {
  account: ["Hesap ve oturum bilgileri", "Account and session data"],
  profile: ["Profil bilgileri ve görünürlük", "Profile data and visibility"],
  post: ["Paylaşım ve taslaklar", "Sharing and drafts"],
  message: ["Mesajları sohbet katılımcıları görebilir.", "Participants can see messages."],
  review: ["İnceleme ve görünürlük", "Review visibility"],
  report: ["Bildirim verileri", "Report data"],
  data: ["Veri hakların", "Your data rights"],
  feedback: ["Başvuru yolları", "Request options"],
  menu: ["Gizlilik", "Privacy"],
};
export function PrivacyLink({ area }: { area: keyof typeof notes }) {
  const tr = useLang().lang === "tr";
  const rights = area === "feedback" || area === "data";
  return (
    <div
      data-card-control
      className="flex flex-wrap items-center gap-x-1 py-1 text-xs leading-5 text-muted-foreground"
    >
      <span>{notes[area][tr ? 0 : 1]} ·</span>
      <a
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 hover:text-foreground"
        href={rights ? "/data-rights" : "/kvkk"}
      >
        {rights || area === "menu" ? "KVKK" : tr ? "KVKK aydınlatma metni" : "KVKK notice"}
        <span className="sr-only">{tr ? " (yeni sekme)" : " (new tab)"}</span>
      </a>
      {area === "account" && (
        <a
          href="/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="ml-1 underline underline-offset-2"
        >
          {tr ? "Gizlilik" : "Privacy"}
        </a>
      )}
    </div>
  );
}
