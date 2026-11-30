import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// One source image (SVG or PNG, ideally 512x512+). To use an emoji, edit the <text> in public/icon.svg.
export default defineConfig({
  preset: minimal2023Preset,
  images: ['public/icon.svg'],
});
