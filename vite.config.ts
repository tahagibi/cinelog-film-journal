import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { loadEnv } from "vite";

// Use the same public project settings during bundling and at runtime.
// The service key and TMDB key belong only in Worker secrets.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_SUPABASE_");
  const url = env["VITE_SUPABASE_URL"];
  const key = env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (
    mode === "production" &&
    (!url?.startsWith("https://") || !key?.startsWith("sb_publishable_"))
  )
    throw Error("Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in the build environment");
  return {
    resolve: { tsconfigPaths: true, dedupe: ["react", "react-dom"] },
    plugins: [
      tailwind(),
      tanstackStart({ server: { entry: "server" } }),
      react(),
      nitro({
        preset:
          process.env["VERCEL"] === "1"
            ? "vercel"
            : process.env["CF_PAGES"] === "1"
              ? "cloudflare_pages"
              : "cloudflare_module",
        cloudflare: {
          deployConfig: process.env["CF_PAGES"] !== "1",
          wrangler: {
            name: "cinelog",
            keep_vars: true,
            vars: { SUPABASE_URL: url ?? "", SUPABASE_PUBLISHABLE_KEY: key ?? "" },
          },
        },
      }),
    ],
  };
});
