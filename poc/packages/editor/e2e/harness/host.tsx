import { CssBaseline, GlobalStyles, ThemeProvider, createTheme } from '@mui/material';
import type { ReactNode } from 'react';

// A typical Meta4-style host: MUI typography on h1..h6 / p, link colour, button and input styles, all as emotion global styles.
const theme = createTheme({
  typography: {
    fontFamily: '"Roboto Slab", Georgia, serif',
    h1: { fontSize: '3.5rem', fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.02em' },
    h2: { fontSize: '2.75rem', fontWeight: 700, lineHeight: 1.2 },
    h3: { fontSize: '2rem', fontWeight: 600, lineHeight: 1.3 },
    body1: { fontSize: '1.125rem', lineHeight: 1.75, letterSpacing: '0.01em' },
    body2: { fontSize: '0.8rem' },
  },
  palette: { primary: { main: '#7b1fa2' }, text: { primary: '#222244' }, background: { default: '#f4f0ff' } },
});

const t = theme.typography;

const rules = {
  body: { ...t.body1, color: theme.palette.text.primary },
  'h1, h2, h3, h4, h5, h6': { fontFamily: '"Playfair Display", serif', margin: '0 0 0.6em', color: '#112233', textTransform: 'uppercase' },
  h1: t.h1,
  h2: t.h2,
  h3: t.h3,
  p: { ...t.body1, margin: '0 0 1.2em', textAlign: 'justify' },
  small: { ...t.body2, fontStyle: 'italic' },
  a: { color: '#d81b60', textDecoration: 'underline', fontWeight: 600 },
  'a:hover': { color: '#880e4f' },
  'ul, ol': { margin: '1em 0', paddingLeft: '2.5em', listStyleType: 'square' },
  li: { marginBottom: '0.4em' },
  label: { display: 'block', marginBottom: '12px', fontWeight: 700, color: '#aa0000' },
  'button, input, textarea, select': { fontFamily: 'inherit', fontSize: '1.2rem', letterSpacing: '0.05em' },
  button: { background: '#7b1fa2', color: '#fff', border: '3px solid #4a148c', borderRadius: '24px', padding: '14px 28px', cursor: 'pointer', textTransform: 'uppercase' },
  'input, textarea': { border: '2px solid #00897b', borderRadius: '0', padding: '14px', background: '#e0f2f1', color: '#004d40', width: '100%', display: 'block' },
  'section, header, footer, nav, form, div, span': { fontFamily: 'inherit', lineHeight: 1.9 },
  'section, header, footer, form': { padding: '8px', margin: '4px 0' },
  img: { maxWidth: '50%', border: '4px dotted #999', display: 'inline' },
  '*, *::before, *::after': { letterSpacing: '0.02em', wordSpacing: '1px' },
  'h1 a, h2 a, ul li, ul li a, form label': { color: '#ff6f00', fontSize: '1.3em' },
} as const;

const variant = new URLSearchParams(location.search).get('host');
const extra =
  variant === 'scoped'
    ? { '.app-shell p': { color: '#ff0000' }, '.app-shell a': { textDecoration: 'underline' } }
    : variant === 'important'
      ? { 'p, h1': { color: '#ff0000 !important' } }
      : variant === 'pseudo'
        ? { 'button:disabled': { background: '#ff0000' }, 'a:hover': { color: '#00ff00' } }
        : {};

export function Host({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <GlobalStyles styles={{ ...rules, ...extra } as never} />
      <div className="app-shell">{children}</div>
    </ThemeProvider>
  );
}
