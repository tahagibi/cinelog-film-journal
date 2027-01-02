export const titles = {
  privacy: "Privacy policy",
  terms: "Terms of use",
  "community-guidelines": "Community guidelines",
  changelog: "Release notes",
} as const;
export type InfoKey = keyof typeof titles;
