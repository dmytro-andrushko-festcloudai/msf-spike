'use client';

import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { useState } from 'react';
import { CITIES, FAQ, MODAL, TABS } from '../content';

// Literal copies of --color-primary-default / --color-text / --color-bg / --radius-md / --font-body from tokens.css:
// MUI derives hover and alpha colours from palette values, which it cannot do with var().
const theme = createTheme({
  palette: { primary: { main: '#0b5fff' }, text: { primary: '#1a1a1a' }, background: { default: '#ffffff' } },
  shape: { borderRadius: 8 },
  typography: { fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
  spacing: 8,
});

const button = {
  textTransform: 'none',
  font: 'inherit',
  px: 'var(--space-3)',
  py: 'var(--space-2)',
  borderRadius: 'var(--radius-md)',
} as const;

export function Widgets() {
  const [open, setOpen] = useState(false);
  const [city, setCity] = useState('Kyiv');
  const [tab, setTab] = useState(TABS[0]!.id);

  return (
    <ThemeProvider theme={theme}>
      <Button variant="contained" disableElevation sx={button} onClick={() => setOpen(true)}>
        {MODAL.trigger}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} aria-labelledby="bench-dialog-title">
        <DialogTitle id="bench-dialog-title" sx={{ fontSize: 20 }}>
          {MODAL.title}
        </DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 'var(--space-3)', width: 420, maxWidth: '100%' }}>
          <p style={{ margin: 0 }}>{MODAL.body}</p>
          <Button variant="contained" disableElevation sx={button} onClick={() => setOpen(false)}>
            {MODAL.close}
          </Button>
        </DialogContent>
      </Dialog>

      <FormControl sx={{ minWidth: 220 }}>
        <InputLabel id="bench-city-label">City</InputLabel>
        <Select labelId="bench-city-label" label="City" value={city} onChange={(e) => setCity(e.target.value)}>
          {CITIES.map((c) => (
            <MenuItem key={c} value={c}>
              {c}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <Box>
        <Tabs value={tab} onChange={(_, v: string) => setTab(v)} sx={{ borderBottom: '1px solid var(--color-text)' }}>
          {TABS.map((t) => (
            <Tab key={t.id} value={t.id} label={t.label} sx={{ textTransform: 'none', font: 'inherit' }} />
          ))}
        </Tabs>
        {TABS.map((t) => (
          <Box key={t.id} role="tabpanel" hidden={tab !== t.id} sx={{ py: 'var(--space-3)' }}>
            {tab === t.id && t.body}
          </Box>
        ))}
      </Box>

      <Box>
        {FAQ.map((f) => (
          <Accordion key={f.id} disableGutters square elevation={0} sx={{ borderBottom: '1px solid var(--color-text)', '&::before': { display: 'none' } }}>
            <AccordionSummary sx={{ px: 0, font: 'inherit' }}>{f.question}</AccordionSummary>
            <AccordionDetails sx={{ px: 0 }}>{f.answer}</AccordionDetails>
          </Accordion>
        ))}
      </Box>
    </ThemeProvider>
  );
}
