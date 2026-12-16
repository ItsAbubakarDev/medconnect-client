// Tailwind v4 through PostCSS.
//
// The production build runs on webpack (see package.json "build"), because Turbopack
// spawns separate Node worker processes for CSS loaders and connects to them over
// loopback — Hostinger's build container kills those, and the build dies on
// @livekit/components-styles. PostCSS runs in-process, so no worker is needed.
//
// Turbopack reads this file too, so `next dev` still gets Tailwind.
const config = {
  plugins: ["@tailwindcss/postcss"],
};

export default config;
