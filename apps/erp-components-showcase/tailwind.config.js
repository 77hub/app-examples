/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './src/**/*.{ts,tsx}',
    '../../components/primitives/**/*.{ts,tsx}',
    '../../components/erp/**/*.{ts,tsx}',
    '../../components/data-views/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        border: 'var(--border, #e2e8f0)',
        input: 'var(--input, var(--border, #e2e8f0))',
        ring: 'var(--ring, var(--primary, #2563eb))',
        background: 'var(--background, #f6f8fc)',
        foreground: 'var(--foreground, #0f172a)',
        card: {
          DEFAULT: 'var(--card, #ffffff)',
          foreground: 'var(--card-foreground, var(--foreground, #0f172a))',
        },
        popover: {
          DEFAULT: 'var(--popover, var(--card, #ffffff))',
          foreground: 'var(--popover-foreground, var(--foreground, #0f172a))',
        },
        primary: {
          DEFAULT: 'var(--primary, #2563eb)',
          foreground: 'var(--primary-foreground, #ffffff)',
        },
        secondary: {
          DEFAULT: 'var(--secondary, #f1f5f9)',
          foreground: 'var(--secondary-foreground, #0f172a)',
        },
        muted: {
          DEFAULT: 'var(--muted, #f1f5f9)',
          foreground: 'var(--muted-foreground, #64748b)',
        },
        accent: {
          DEFAULT: 'var(--accent, #eef2ff)',
          foreground: 'var(--accent-foreground, #1e293b)',
        },
        destructive: {
          DEFAULT: 'var(--destructive, #ef4444)',
          foreground: 'var(--destructive-foreground, #ffffff)',
        },
      },
      borderRadius: {
        lg: 'var(--radius, 0.5rem)',
        md: 'calc(var(--radius, 0.5rem) - 2px)',
        sm: 'calc(var(--radius, 0.5rem) - 4px)',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 12px rgba(15, 23, 42, 0.04)',
      },
    },
  },
  plugins: [],
};
