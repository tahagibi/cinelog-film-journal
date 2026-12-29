// Only the two bundled demo accounts used paths private to the former host.
export function avatarSource(src: string | null) {
  if (src === "/__l5e/assets-v1/18736a58-fb7d-4d67-a2bf-38029217960b/cinelog-avatar-noor.jpg")
    return "/noor.svg";
  if (src === "/__l5e/assets-v1/ea5a39fd-6829-4b6f-b459-26923fbfe22b/cinelog-avatar-theo.jpg")
    return "/theo.svg";
  return src;
}
