# Dependency Audit — 12 Candidate Root Packages

- **Audit Scope**: Root `package.json` (checked across `src/`, `tests/`, `scripts/`, `site-public/src/`, `next.config.ts`, `tailwind.config.ts`, `eslint.config.mjs`, `vitest.config.ts`).
- **Action Taken**: **None** (read-only audit; `package.json` and lockfiles untouched).

## Evidence Matrix

| Package | Version | Root Refs | `site-public` Refs | Notes / Relationships | Removal Risk | Recommendation |
| --- | --- | --- | --- | --- | --- | --- |
| `@mdxeditor/editor` | `^3.39.1` | 0 | 0 | Heavy rich-text editor; unused template leftover | Low | Remove in dedicated pruning PR |
| `react-syntax-highlighter` | `^15.6.1` | 0 | 0 | Code block highlighter; unused | Low | Remove in dedicated pruning PR |
| `z-ai-web-dev-sdk` | `^0.0.18` | 0 | 0 | Scaffold SDK; unused in app or scripts | Low | Remove in dedicated pruning PR |
| `cmdk` | `^1.1.1` | 0 | 0 | Command palette primitive; not imported by `ck-command.tsx` | Low | Remove in dedicated pruning PR |
| `input-otp` | `^1.4.2` | 0 | 0 | OTP input primitive; unused | Low | Remove in dedicated pruning PR |
| `embla-carousel-react` | `^8.6.0` | 0 | 0 | Carousel library; unused | Low | Remove in dedicated pruning PR |
| `react-resizable-panels` | `^3.0.3` | 0 | 0 | Resizable split panes; unused | Low | Remove in dedicated pruning PR |
| `zustand` | `^5.0.6` | 0 | 0 | State manager; app uses React state + TanStack Query | Low | Remove in dedicated pruning PR |
| `next-intl` | `^4.3.4` | 0 | 0 | i18n library; app uses custom `src/lib/i18n.tsx` | Low | Remove in dedicated pruning PR |
| `@dnd-kit/core` | `^6.3.1` | 0 | 0 | Drag-and-drop; paired with `@dnd-kit/sortable` & `@dnd-kit/utilities` (verify all 3 together) | Low | Remove trio together in pruning PR |
| `@reactuses/core` | `^6.0.5` | 0 | 0 | Hook utility collection; unused | Low | Remove in dedicated pruning PR |
| `react-markdown` | `^10.1.0` | 0 | 0 | Markdown renderer; unused | Low | Remove in dedicated pruning PR |

## Verified Active Packages (Do Not Remove)
- `vaul` (6 references) and `@tanstack/react-query` (2 references) were verified as **in use** and excluded from removal candidates.
