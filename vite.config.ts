import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The forecast card is ~167 KB of JSON. Vite inlines imported JSON into the
// bundle, which is what we want: one copy of the forecast, shipped with the
// code, impossible to get out of step with the parity test.
export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 900 },
});
