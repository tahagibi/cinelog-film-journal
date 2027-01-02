import { InfoLinks } from "@/components/info-links";
import { Brand } from "@/components/brand";
import { LangSwitch } from "@/components/language";
import { useLang } from "@/lib/i18n";
import { createFileRoute, redirect } from "@tanstack/react-router";

import { SignInControls } from "@/components/auth-controls";
import { Poster } from "@/components/poster";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { error?: string; error_description?: string } => {
    const error = s["error"];
    const description = s["error_description"];
    return {
      ...(typeof error === "string" ? { error } : {}),
      ...(typeof description === "string" ? { error_description: description } : {}),
    };
  },
  ssr: true,
  beforeLoad: ({ context }) => {
    if (context.session) throw redirect({ to: "/feed" });
  },
  head: () =>
    pageHead(
      "CineLog",
      "Your personal film vault: log what you watch, share reviews with your circle and find what to watch next.",
    ),
  component: Landing,
});

const FEATURES = [
  { title: "Your vault", text: "Mark films watched, rate them and keep notes only you can read." },
  {
    title: "Your circle",
    text: "Follow people whose taste you trust and talk about their reviews.",
  },
  {
    title: "Your next film",
    text: "Picks drawn from the genres, directors and cast you rate highest.",
  },
];

function Landing() {
  const search = Route.useSearch();
  const { lang, t } = useLang();
  const tr = lang === "tr";
  const features = tr
    ? [
        {
          title: "Arşivin",
          text: "İzlediklerini kaydet, puan ver ve yalnızca senin okuyabileceğin notlar al.",
        },
        {
          title: "Çevren",
          text: "Film zevkine güvendiğin kişileri takip et ve incelemelerine yorum yap.",
        },
        {
          title: "Sıradaki filmin",
          text: "Sevdiğin türler, yönetmenler ve oyunculardan yola çıkan önerileri keşfet.",
        },
      ]
    : FEATURES;
  return (
    <div className="grain min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center gap-2.5 px-6 py-7">
        <Brand />
        <div className="ml-auto">
          <LangSwitch />
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl items-center gap-14 px-6 pb-20 pt-6 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
        <div>
          <h1 className="font-display text-4xl font-semibold leading-[1.1] sm:text-6xl">
            {tr ? "İzlediğin her film" : "Every film you've seen,"}{" "}
            <em className="font-semibold italic">{tr ? "aklında kalsın." : "remembered."}</em>
          </h1>
          <p className="mt-5 max-w-lg text-base text-soft sm:text-lg">
            {tr
              ? "CineLog, arkadaşlarınla paylaşabileceğin bir film günlüğü. İzlediklerini kaydet, jenerik akarken incelemeni yaz ve bu gece ne izleyeceğine karar ver."
              : "CineLog is a film diary with friends in it. Log what you watch, write the review while the credits roll, and get a short list for tonight."}
          </p>
          {search.error ? (
            <div
              role="alert"
              className="mt-6 max-w-lg rounded-[14px] border border-primary/40 bg-primary/10 px-4 py-3 text-sm"
            >
              <p className="font-medium">{t("Sign-in did not complete.")}</p>
              <p className="mt-1 text-soft">
                {search.error_description ??
                  (tr
                    ? "Hiçbir şey değişmedi. Aşağıdan yeniden dene."
                    : "Nothing was changed. Start again below.")}
              </p>
            </div>
          ) : null}
          <div className="mt-8">
            <SignInControls />
          </div>
          <dl className="mt-12 grid gap-6 sm:grid-cols-3">
            {features.map((f) => (
              <div key={f.title}>
                <dt className="font-display text-lg font-semibold">{f.title}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{f.text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative mx-auto h-[340px] w-full max-w-md sm:h-[440px]" aria-hidden>
          <Poster
            src="https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg"
            title=""
            priority
            className="absolute left-0 top-10 w-[42%] -rotate-6"
          />
          <Poster
            src="https://image.tmdb.org/t/p/w500/9xjZS2rlVxm8SFx8kPC3aIGCOYQ.jpg"
            title=""
            priority
            className="absolute right-0 top-10 w-[42%] rotate-6"
          />
          <Poster
            src="https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg"
            title=""
            priority
            className="absolute left-1/2 top-0 w-[48%] -translate-x-1/2"
          />
        </div>
      </main>
      <footer className="mx-auto max-w-6xl px-6 py-6">
        <InfoLinks />
      </footer>
    </div>
  );
}
