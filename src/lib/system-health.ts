export const healthIds = [
  "runtime",
  "database",
  "write",
  "auth",
  "security",
  "storage",
  "chat",
  "notifications",
  "posts",
  "media",
  "sync",
  "tmdb",
  "catalogue",
  "reminders",
  "sessions",
  "library",
  "notes",
  "discussion",
] as const;
export type HealthId = (typeof healthIds)[number];
export type HealthStatus = "ok" | "limited" | "failed" | "unknown";
export type HealthCheck = { id: HealthId; status: HealthStatus; ms: number | null };
export type HealthHistory = {
  errors: number;
  samples: number;
  failed_samples: number;
  recent: { slot: string; checked_at: string; failed: number; total: number }[];
};
export type DetachedItem = {
  group: number;
  created: string;
  eligible: string;
  kind: "like" | "vote" | "comment" | "heart" | "other";
};
export type WindowStats = {
  days: number;
  samples: number;
  failed: number;
  unknown: number;
  ms: number;
  last_ok: string | null;
  last_failed: string | null;
};
export type SystemHealth = {
  items?: DetachedItem[] | undefined;
  windows?: WindowStats[] | undefined;
  extended?: boolean;
  checked: string;
  checks: HealthCheck[];
  queued: number | null;
  detached: number | null;
  version: string | null;
  usage: { db_bytes: number; storage_bytes: number; storage_objects: number } | null;
  history: HealthHistory | null;
  deployment: { host: string; commit: string | null; environment: string | null };
};
export const labels: Record<HealthId, [string, string, string, string]> = {
  runtime: [
    "Uygulama sunucusu",
    "App server",
    "Sunucu bu raporu yanıtladı. Sürekli erişim ayrıca izlenmiyor.",
    "This request reached the app server; not an external uptime check.",
  ],
  database: [
    "Veritabanı okuma",
    "Database read",
    "Yönetim sorgusunun geçerli bir sonuç döndürmesi beklenir.",
    "Authorized management read query.",
  ],
  write: [
    "Veritabanı yazma",
    "Database write",
    "Yalnızca bağımsız test kaydı yazılır; üye verisi değişmez.",
    "Writes only an isolated diagnostic row; no member data changes.",
  ],
  auth: [
    "Kimlik doğrulama",
    "Authentication",
    "Mevcut yönetici hesabı sorgulanır; giriş/kayıt uçtan uca testi değildir.",
    "Looks up the current owner; not an end-to-end login or signup test.",
  ],
  security: [
    "Güvenlik yapılandırması",
    "Security configuration",
    "Açık şemadaki RLS ve tanılama erişim izinleri kontrolü; tüm politikaların testi değil.",
    "Checks public-schema RLS and diagnostic grants, not all access policies.",
  ],
  storage: [
    "Özel depolama",
    "Private storage",
    "Sohbet, gönderi ve medya alanlarının özel olduğu ve erişilebilirliği.",
    "Checks that chat, post and media buckets are private and accessible.",
  ],
  chat: [
    "Mesajlaşma",
    "Messaging",
    "Yönetici hesabının sohbet listesine erişim sınanır. Mesaj gönderilmez.",
    "Checks access to the administrator’s inbox index. No messages are sent.",
  ],
  notifications: [
    "Bildirimler",
    "Notifications",
    "Mevcut hesabın inceleme bildirimi sorgusu; teslim testi değil.",
    "Queries current account review alerts; not a delivery test.",
  ],
  posts: [
    "Gönderiler ve incelemeler",
    "Posts and reviews",
    "Gönderi deposu ve inceleme tablosu okuma kontrolü; içerik yayınlanmaz.",
    "Checks reading post storage and reviews; does not publish content.",
  ],
  media: [
    "Fotoğraf depolama",
    "Photo storage",
    "Profil görsellerinin dizini listelenir. Dosya yüklenmez veya indirilmez.",
    "Lists profile image metadata without uploads or downloads.",
  ],
  sync: [
    "Cihazlar arası eşitleme",
    "Device sync",
    "Yöneticinin arşiv sürümleri listelenir. İki cihaz arasında aktarım sınanmaz.",
    "Lists the administrator’s library revisions. Device transfer is untested.",
  ],
  tmdb: ["TMDB", "TMDB", "TMDB yapılandırma isteği.", "TMDB configuration endpoint."],
  catalogue: [
    "Film arama ve detay",
    "Film search and details",
    "Sabit bir test filmiyle arama ve detay API yanıtı doğrulanır.",
    "Verifies search and detail API responses with a known test movie.",
  ],
  sessions: [
    "Hesap oturumları",
    "Account sessions",
    "Yönetici oturumunun listede bir kez bulunduğu doğrulanır. Çıkış yapılmaz.",
    "Verifies a single current session. No sign-out is performed.",
  ],
  library: [
    "Arşiv ve izleme listesi",
    "Vault and watchlist",
    "Oturum sahibinin arşiv sorgusu sınanır. Kayıt eklenmez.",
    "Checks access to the current member’s library without adding entries.",
  ],
  notes: [
    "Özel notlar",
    "Private notes",
    "Not içeriği indirilmeden okuma isteği sınanır.",
    "Checks access without downloading notes.",
  ],
  discussion: [
    "Yorum ve beğeniler",
    "Comments and likes",
    "Yorum ve beğeni sorguları sınanır. İçerik gönderilmez.",
    "Tests comment and like queries without publishing.",
  ],
  reminders: [
    "Vizyon hatırlatıcıları",
    "Release reminders",
    "Hesap erişimi ve örnek Türkiye vizyon tarihinden hatırlatma günü hesabı sınanır. Bildirim gönderilmez.",
    "Checks account access and scheduling from a sample Turkish release date. No alert is sent.",
  ],
};
export function summarize(checks: HealthCheck[]) {
  const totals = { ok: 0, limited: 0, failed: 0, unknown: 0 };
  for (const c of checks) totals[c.status]++;
  return totals;
}
export function advice(id: HealthId, tr: boolean) {
  const t = (a: string, b: string) => (tr ? a : b);
  switch (id) {
    case "runtime":
      return t(
        "Yayın durumunu ve Vercel günlüklerini kontrol et.",
        "Check deployment status and Vercel logs.",
      );
    case "security":
      return t(
        "Satır güvenliği ile tanılama izinlerini gözden geçir.",
        "Review row security and diagnostic permissions.",
      );
    case "sessions":
    case "auth":
      return t(
        "Oturumunu yenile ve doğrulama hizmetini kontrol et.",
        "Refresh the session and check the authentication service.",
      );
    case "catalogue":
    case "tmdb":
    case "reminders":
      return t(
        "TMDB hizmet durumunu ve film verilerini kontrol et.",
        "Check TMDB availability and movie data.",
      );
    case "chat":
    case "sync":
    case "posts":
    case "storage":
    case "media":
      return t(
        "Özel depolama durumunu, kotayı ve erişim izinlerini incele.",
        "Check private storage availability, quota and permissions.",
      );
    default:
      return t(
        "Veritabanı bağlantısını ve ilgili sorgu günlüklerini incele.",
        "Review database connectivity and query logs.",
      );
  }
}
