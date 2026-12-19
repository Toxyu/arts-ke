import { defineConfig } from "vite";

export default defineConfig({
  appType: "mpa",
  base: "/",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: [
        "index.html",
        "auth.html",
        "account.html",
        "category.html",
        "studio.html",
        "enquiry.html",
        "auctions.html",
        "admin.html",
      ],
    },
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3000",
        changeOrigin: true,
      },
    },
  },
});
