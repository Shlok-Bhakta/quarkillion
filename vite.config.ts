import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "/quarkillion/",
  plugins: [react()],
  test: { include: ["shared/**/*.test.ts", "src/**/*.test.ts"] },
});
