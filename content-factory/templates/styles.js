// Shared Varzea Futsal Design System styles for social cards & carousels
// Strictly flat dark mode (#09090B / #121215 / 1px solid #242429), surgical #BDFF06,
// Geist + Geist Mono, zero drop shadows and zero heavy decorative gradients.

export const VF_MONOGRAM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 808.91 619.32" width="56" height="43" aria-hidden="true">
  <polygon points="280.01 503.14 0 61.46 93.85 61.16 116.36 96.86 277.13 350.14 476.12 0 780.44 0.25 690.82 25.24 551.71 25.22 433.7 232.86 280.01 503.14" fill="#fff"/>
  <polygon points="694.1 247.5 646.14 331.7 515.79 331.65 353.41 619.32 303.16 539.55 573.14 61.32 808.91 61.34 760.72 145.37 621.13 145.36 563.13 247.38 694.1 247.5" fill="#fff"/>
  <polygon points="437.24 574.52 550 374.9 667.53 374.84 706.99 306.75 707.45 393.52 437.24 574.52" fill="#bffc01"/>
  <polygon points="274.83 271.69 184.48 129.07 389.34 71.53 274.83 271.69" fill="#bffc01"/>
  <polygon points="230.05 493.38 80.53 393.49 80.67 258.4 230.05 493.38" fill="#bffc01"/>
</svg>`;

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const BASE_DOCUMENT_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Geist+Mono:wght@500;600;700&family=Geist:wght@400;500;600;700;800&display=swap');

  :root {
    --bg: #09090B;
    --surface: #121215;
    --surface-elevated: #17171B;
    --border: #242429;
    --border-strong: #34343C;
    --accent: #BDFF06;
    --accent-ink: #09090B;
    --text: #F4F4F5;
    --muted: #A1A1AA;
    --subtle: #71717A;
    --font-sans: 'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif;
    --font-mono: 'Geist Mono', ui-monospace, SFMono-Regular, monospace;
  }

  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  html, body {
    background: var(--bg);
    color: var(--text);
    font-family: var(--font-sans);
    -webkit-font-smoothing: antialiased;
    overflow: hidden;
  }

  .mono {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 10px 22px;
    border-radius: 9999px;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--text);
    font-size: 22px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .pill--accent {
    background: var(--accent);
    color: var(--accent-ink);
    border-color: var(--accent);
    font-family: var(--font-mono);
    font-weight: 700;
  }

  .brand-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding-bottom: 28px;
    border-bottom: 1px solid var(--border);
  }

  .brand-lockup {
    display: flex;
    align-items: center;
    gap: 16px;
    font-size: 30px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .footer-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding-top: 28px;
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 24px;
  }

  .footer-url {
    font-family: var(--font-mono);
    font-weight: 700;
    color: var(--accent);
    letter-spacing: -0.01em;
  }
`;
