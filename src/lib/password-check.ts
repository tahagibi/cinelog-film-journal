// SHA-1 is the lookup format required by Pwned Passwords, never used for password storage.
// Compare locally after submission. Only a five-character prefix leaves this function.
export async function exposedPassword(
  password: string,
  lookup: (prefix: string) => Promise<string>,
) {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
  const hex = Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  const range = await lookup(hex.slice(0, 5));
  let valid = false;
  for (const line of range.trim().split(/\r?\n/)) {
    if (!/^[A-F0-9]{35}:\d+$/i.test(line)) throw Error("Invalid password range");
    const [suffix, count] = line.split(":");
    if (Number(count) > 0) {
      valid = true;
      if (suffix!.toUpperCase() === hex.slice(5)) return true;
    }
  }
  if (!valid) throw Error("Missing password range");
  return false;
}
