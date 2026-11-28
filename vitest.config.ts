import { defineConfig } from 'vitest/config'

// Unit test: hàm thuần + service của main (electron được mock trong từng file test).
// Chạy bằng `npm test` (qua scripts/vitest.mjs — xử lý chữ hoa ổ đĩa trên Windows).
// E2E chạy riêng bằng Electron thật: `npm run test:e2e` (xem tests/e2e/README.md).
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node'
  }
})
