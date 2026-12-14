// Set to false and redeploy to restore the staff desk. Guest checkout has its own switch.
export const ADMIN_MAINTENANCE = true;

const headers = {
  "Cache-Control": "private, no-store",
  "Retry-After": "3600",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
};

export function unavailable() {
  return Response.json({ ok: false, error: "The Reserve staff dashboard is under maintenance. Please try again later." },
    { status: 503, headers });
}

export function maintenancePage() {
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Staff maintenance | Reserve</title>
  <link rel="icon" href="/images/R.svg">
  <link rel="stylesheet" href="/reservation-results.css">
  <style>
    .header-brand { grid-column: 2; }
    .result-content { text-align: center; }
    .status-label { color: var(--copper); justify-content: center; }
    .status-label::before, .status-label::after { content: ""; width: 40px; height: 1px; background: var(--gold); margin: 0; }
    h1, .result-intro { margin-inline: auto; text-wrap: balance; }
    .result-intro:lang(ka) { font-size: 15px; }
    .text-link { margin-top: 24px; }
  </style>
</head>
<body>
  <header class="site-header">
    <a class="header-brand" href="/"><img src="/images/logoblack.svg" alt="Reserve"></a>
  </header>
  <main class="result-main">
    <div class="result-content">
      <p class="status-label">Staff dashboard</p>
      <h1>Under maintenance</h1>
      <p class="result-intro">The staff dashboard is temporarily unavailable. Please try again later.</p>
      <p class="result-intro" lang="ka">ადმინისტრაციის გვერდზე ტექნიკური სამუშაოები მიმდინარეობს. გთხოვთ, მოგვიანებით სცადოთ.</p>
      <a class="text-link" href="/">Back to Reserve</a>
    </div>
  </main>
</body>
</html>`, {status: 503, headers: {
    ...headers,
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  }});
}
