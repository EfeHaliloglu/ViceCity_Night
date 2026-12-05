import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build --mode single` → çift tıklanabilir tek HTML (dist-single/NeonSahil.html)
// `vite build`               → GitHub Pages sürümü (alt yol: /ViceCity_Night/)
export default defineConfig(({ mode, command }) =>
  mode === 'single'
    ? {
        plugins: [viteSingleFile()],
        build: { outDir: 'dist-single', emptyOutDir: true },
      }
    : { base: command === 'build' ? '/ViceCity_Night/' : '/' }
);
