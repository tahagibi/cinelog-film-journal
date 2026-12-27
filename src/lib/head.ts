/** Head tags for one page: title, description and their sharing twins. */
export function pageHead(title: string, description: string) {
  const full = title === "CineLog" ? title : `${title} · CineLog`;
  return {
    meta: [
      { title: full },
      { name: "description", content: description },
      { property: "og:title", content: full },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}
