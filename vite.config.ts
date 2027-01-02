import { defineConfig } from "vite";

// Exact v0 preview hostnames only. Never use `true` or a catch-all here.
// Add more exact names via PREVIEW_ALLOWED_HOSTS="a.example,b.example" in .env when the preview host changes.
const previewHosts = ["sb-26fhbr4vcvuu.vercel.run", "workspace-rykcvm4v-e304a1630db33555.v0.build"];
const extraHosts = (process.env.PREVIEW_ALLOWED_HOSTS || "")
  .split(",")
  .map((host) => host.trim().toLowerCase())
  .filter((host) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host));

export default defineConfig({
  server: { host: "0.0.0.0", allowedHosts: [...previewHosts, ...extraHosts] },
});
