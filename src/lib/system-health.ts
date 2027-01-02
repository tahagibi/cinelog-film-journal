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
export type SystemHealth = {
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
    "Bu sunucu isteği yanıt verdi; dış erişim ve kesintisiz çalışma ölçümü değil.",
    "This request reached the app server; not an external uptime check.",
  ],
  database: [
    "Veritabanı okuma",
    "Database read",
    "Yetkili yönetim sorgusu gerçekleşti.",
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
    "Özel sohbet deposunda test dizini listelenir; mesaj gönderilmez.",
    "Lists an isolated path in chat storage; no message is sent.",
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
    "Medya deposu listelenir; gerçek yükleme/gösterim testi değildir.",
    "Lists media storage; not a real upload/render test.",
  ],
  sync: [
    "Cihazlar arası eşitleme",
    "Device sync",
    "Özel arşiv depolama erişimi; iki cihaz arasında eşitleme testi değil.",
    "Checks library storage access; not a two-device sync test.",
  ],
  tmdb: ["TMDB", "TMDB", "TMDB yapılandırma isteği.", "TMDB configuration endpoint."],
  catalogue: [
    "Film arama ve detay",
    "Film search and details",
    "Sabit bir test filmiyle arama ve detay API yanıtı doğrulanır.",
    "Verifies search and detail API responses with a known test movie.",
  ],
  reminders: [
    "Vizyon hatırlatıcıları",
    "Release reminders",
    "Hesaba bağlı tablo okunur ve TMDB vizyon tarihi sorgulanır; bildirim teslimi testi değil.",
    "Reads account-scoped table and queries TMDB release date; not a delivery test.",
  ],
};
export function summarize(checks: HealthCheck[]) {
  const totals = { ok: 0, limited: 0, failed: 0, unknown: 0 };
  for (const c of checks) totals[c.status]++;
  return totals;
}
