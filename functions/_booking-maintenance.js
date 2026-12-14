// Set to false and redeploy to restore both the original forms and public checkout.
export const PUBLIC_BOOKING_PAUSED = true;

const copy = {
  en: {
    label: "Reservations",
    heading: "Online bookings are paused",
    message: "We’re sorry, our booking system is undergoing maintenance. Please check back soon.",
    home: "/", back: "Back to Reserve", menu: "View menu", pdf: "/menu.pdf",
    address: "3 9 Aprili Street, Tbilisi", language: "Language",
  },
  ka: {
    label: "დაჯავშნა",
    heading: "ონლაინ დაჯავშნა დროებით შეჩერებულია",
    message: "ბოდიშს გიხდით, დაჯავშნის სისტემაში ტექნიკური სამუშაოები მიმდინარეობს. გთხოვთ, მოგვიანებით სცადოთ.",
    home: "/ge", back: "Reserve-ზე დაბრუნება", menu: "მენიუს ნახვა", pdf: "/menuge.pdf",
    address: "9 აპრილის ქუჩა 3, თბილისი", language: "ენა",
  },
};

export function pausedCheckout(request) {
  const lang = new URL(request.url).searchParams.get("lang") === "ka" ? "ka" : "en";
  return Response.json({ ok: false, error: copy[lang].message }, {
    status: 503, headers: { "Cache-Control": "no-store" },
  });
}

export function bookingPage(lang) {
  return (context) => {
    if (!PUBLIC_BOOKING_PAUSED) return context.next();
    const t = copy[lang];
    const html = `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${t.label} | Reserve</title>
  <link rel="icon" href="/images/R.svg">
  <link rel="stylesheet" href="/reservation-results.css">
  <style>
    .result-main { place-items: center; text-align: center; }
    .result-main::before { content: ""; position: absolute; inset: 0; z-index: -1;
      background: url("/images/test/background3.webp") center / cover; opacity: .32; }
    .status-label, .result-actions, .site-footer { justify-content: center; }
    .status-label { color: var(--copper); }
    .status-label::before, .status-label::after { content: ""; width: 40px; height: 1px; background: var(--gold); margin: 0; }
    h1, .result-intro { margin-inline: auto; }
    .result-intro { max-width: 420px; text-wrap: pretty; }
    h1:lang(ka) { font-size: clamp(26px, 5vw, 42px); line-height: 1.35; }
    .site-footer { text-align: center; }
  </style>
</head>
<body>
  <header class="site-header">
    <nav class="language-nav" aria-label="${t.language}">
      <a href="/reservation" lang="en" aria-current="${lang === "en" ? "page" : "false"}">EN</a>
      <span class="language-divider"></span>
      <a href="/Rge" lang="ka" aria-current="${lang === "ka" ? "page" : "false"}">GE</a>
    </nav>
    <a class="header-brand" href="${t.home}"><img src="/images/logoblack.svg" alt="Reserve"></a>
  </header>
  <main class="result-main">
    <div class="result-content">
      <p class="status-label">${t.label}</p>
      <h1>${t.heading}</h1>
      <p class="result-intro">${t.message}</p>
      <div class="result-actions">
        <a class="primary-link" href="${t.home}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>${t.back}</a>
        <a class="text-link" href="${t.pdf}">${t.menu}</a>
      </div>
    </div>
  </main>
  <footer class="site-footer">${t.address}</footer>
</body>
</html>`;
    return new Response(html, {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  };
}
