import { defineConfig } from 'eslint/config'
import tseslint from '@electron-toolkit/eslint-config-ts'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'
import stylistic from '@stylistic/eslint-plugin'

// ========================================
// HOUSE STYLE
// ========================================
//
// Dự án KHÔNG dùng Prettier cho code TS/TSX: Prettier luôn tự gộp / tách tham số theo
// printWidth, không giữ được kiểu viết "mỗi tham số một dòng" của dự án.
// Thay vào đó, các rule dưới đây kiểm tra style mà không áp một cách xuống dòng duy nhất:
// viết một dòng hay mỗi tham số một dòng đều được, miễn là nhất quán trong một lời gọi.
// Prettier vẫn dùng cho JSON / Markdown / YAML (xem .prettierignore).

const houseStyle = {
  plugins: {
    '@stylistic': stylistic
  },
  rules: {
    // Cùng quy ước với .prettierrc.yaml cũ
    '@stylistic/semi': ['warn', 'never'],
    '@stylistic/quotes': ['warn', 'single', { avoidEscape: true }],
    '@stylistic/jsx-quotes': ['warn', 'prefer-double'],
    '@stylistic/comma-dangle': ['warn', 'never'],
    '@stylistic/indent': ['warn', 2, { SwitchCase: 1 }],
    '@stylistic/max-len': ['warn', {
      code: 120,
      ignoreUrls: true,
      ignoreStrings: true,
      ignoreTemplateLiterals: true,
      ignoreComments: true
    }],

    // Xuống dòng: cho phép cả hai kiểu, nhưng phải nhất quán trong một lời gọi
    '@stylistic/function-call-argument-newline': ['warn', 'consistent'],
    // Tắt: callback một tham số xuống dòng kiểu `.map((x) => ⏎ body ⏎ )` là house style
    '@stylistic/function-paren-newline': 'off',
    '@stylistic/object-curly-newline': ['warn', { consistent: true }],
    '@stylistic/array-bracket-newline': ['warn', 'consistent'],

    // Dòng trống: cho phép 2 dòng trống để tách section
    '@stylistic/no-multiple-empty-lines': ['warn', { max: 2, maxBOF: 1, maxEOF: 0 }],
    '@stylistic/padded-blocks': 'off',

    // Khoảng trắng
    '@stylistic/arrow-parens': ['warn', 'always'],
    '@stylistic/arrow-spacing': 'warn',
    // Tắt: dự án cho phép comment giữa `}` và `else if` để giải thích từng nhánh
    '@stylistic/brace-style': 'off',
    '@stylistic/comma-spacing': 'warn',
    '@stylistic/key-spacing': 'warn',
    '@stylistic/keyword-spacing': 'warn',
    '@stylistic/object-curly-spacing': ['warn', 'always'],
    '@stylistic/space-before-blocks': 'warn',
    '@stylistic/space-infix-ops': 'warn',
    '@stylistic/no-trailing-spaces': 'warn',
    '@stylistic/eol-last': ['warn', 'always'],
    '@stylistic/member-delimiter-style': ['warn', {
      multiline: { delimiter: 'none' },
      singleline: { delimiter: 'semi', requireLast: false }
    }]
  }
}

export default defineConfig(
  { ignores: ['**/node_modules', '**/dist', '**/out'] },
  tseslint.configs.recommended,
  eslintPluginReact.configs.flat.recommended,
  eslintPluginReact.configs.flat['jsx-runtime'],
  {
    settings: {
      react: {
        version: 'detect'
      }
    }
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': eslintPluginReactHooks,
      'react-refresh': eslintPluginReactRefresh
    },
    rules: {
      ...eslintPluginReactHooks.configs.recommended.rules,
      ...eslintPluginReactRefresh.configs.vite.rules
    }
  },
  houseStyle,
  {
    // Script JavaScript thuần (scripts/): JS không có cú pháp khai báo kiểu trả về
    files: ['**/*.{js,mjs,cjs}'],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'off'
    }
  },
  {
    // CommonJS (.cjs — vd. kịch bản e2e chạy trong main của Electron) dùng require là đúng chuẩn
    files: ['**/*.cjs'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off'
    }
  }
)
