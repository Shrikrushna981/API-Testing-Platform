import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const appBase = process.env.VITE_APP_BASE_PATH || "/testing";

export default defineConfig({
  base: appBase.endsWith("/") ? appBase : `${appBase}/`,
  plugins: [react()],
  server: { port: 8008 },
  preview: { port: 8008 },
});
