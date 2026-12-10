import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // सारी e2e files एक ही local DB इस्तेमाल करती हैं: एक-एक करके चलाओ, ताकि
    // एक file का काम (जैसे login पर token सफ़ाई) दूसरी file के data को न छुए।
    fileParallelism: false,
  },
});
