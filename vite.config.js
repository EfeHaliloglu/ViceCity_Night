import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build --mode single` → çift tıklanabilir tek HTML (dist-single/NeonSahil.html)
export default defineConfig(({ mode }) =>
  mode === 'single'
    ? {
        plugins: [viteSingleFile()],
        build: { outDir: 'dist-single', emptyOutDir: true },
      }
    : {}
);
