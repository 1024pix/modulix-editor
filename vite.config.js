import { defineConfig } from 'vite';

export default defineConfig({
  base: '/modulix-editor/',
  configLoader: 'native',
  build: {
    rolldownOptions: {
      input: {
        main: './index.html',
        cheatsheet: './cheatsheet.html',
      },
    },
  },
});
