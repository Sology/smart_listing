import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "happy-dom",
    include: ["app/javascript/smart_listing/**/*.test.ts", "scripts/**/*.test.ts"],
  },
})
