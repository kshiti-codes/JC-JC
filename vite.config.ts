import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

// "./" keeps every link relative, so the built site works from a GitHub Pages sub-path.
export default defineConfig({ base: "./", plugins: [react()] })
