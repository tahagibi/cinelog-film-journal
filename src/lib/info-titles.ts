export const titles = {
  privacy: "Privacy policy",
  kvkk: "KVKK notice",
  "data-rights": "Requests and rights",
  cookies: "Cookies and storage",
  terms: "Terms of use",
  "community-guidelines": "Community guidelines",
  changelog: "Release notes",
} as const;
export type InfoKey = keyof typeof titles;
