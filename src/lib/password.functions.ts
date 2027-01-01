import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Proxy padded ranges so the upstream receives neither user addresses nor account details.
export const passwordRange = createServerFn({ method: "POST" })
  .validator((input) =>
    z
      .string()
      .regex(/^[A-F0-9]{5}$/)
      .parse(input),
  )
  .handler(async ({ data }) => {
    const result = await fetch("https://api.pwnedpasswords.com/range/" + data, {
      headers: { "Add-Padding": "true", "User-Agent": "CineLog-Password-Check" },
      redirect: "error",
      signal: AbortSignal.timeout(6500),
    });
    if (!result.ok) throw Error("Password check unavailable");
    return result.text();
  });
