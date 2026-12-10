// Served as plain HTML when server rendering fails, before React or the app's CSS can load, so it
// carries its own copy of the store's colours and type (see :root in styles.css).
export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>This page didn't load · Anzar's</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Playfair+Display:wght@400&display=swap" />
    <style>
      :root { --bg: oklch(0.978 0.008 92); --fg: oklch(0.225 0.025 157); --muted: oklch(0.49 0.02 157); --primary: oklch(0.285 0.04 157); --on-primary: oklch(0.978 0.008 92); --border: oklch(0.88 0.018 95); }
      * { box-sizing: border-box; }
      body { margin: 0; min-height: 100vh; background: var(--bg); color: var(--fg); font: 14px/1.6 "DM Sans", Arial, sans-serif; }
      header { height: 88px; display: flex; align-items: center; padding: 0 6.2%; border-bottom: 1px solid var(--border); }
      .wordmark { color: var(--fg); font-family: "Playfair Display", Georgia, serif; font-size: 26px; letter-spacing: .12em; text-decoration: none; }
      main { max-width: 440px; margin: 84px auto 0; padding: 0 24px; }
      .eyebrow { margin: 0; color: var(--muted); font-size: 9px; font-weight: 600; letter-spacing: .19em; }
      h1 { margin: 14px 0 0; font-family: "Playfair Display", Georgia, serif; font-size: clamp(34px, 5vw, 48px); font-weight: 400; line-height: 1.05; }
      p.sub { margin: 10px 0 0; color: var(--muted); font-size: 13px; }
      .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
      a.btn, button { height: 36px; padding: 0 16px; border-radius: .375rem; font: 500 14px "DM Sans", Arial, sans-serif; cursor: pointer; display: inline-flex; align-items: center; text-decoration: none; }
      .primary { background: var(--primary); color: var(--on-primary); border: 1px solid var(--primary); }
      .secondary { background: transparent; color: var(--fg); border: 1px solid var(--border); }
    </style>
  </head>
  <body>
    <header><a class="wordmark" href="/">ANZAR'S</a></header>
    <main role="alert">
      <p class="eyebrow">SOMETHING WENT WRONG</p>
      <h1>This page didn't load.</h1>
      <p class="sub">Something went wrong on our side. You can try again, or return to the collections.</p>
      <div class="actions">
        <button class="primary" onclick="location.reload()">Try again</button>
        <a class="btn secondary" href="/">Go home</a>
      </div>
    </main>
  </body>
</html>`;
}
