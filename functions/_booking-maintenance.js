// Set to false and redeploy to restore both the original forms and public checkout.
export const PUBLIC_BOOKING_PAUSED = true;

const phone = "+995 595 31 33 44";
const digits = phone.replace(/\D/g, "");

const copy = {
  en: {
    label: "Reservations",
    heading: "Online bookings are paused",
    intro: "To book a table, call us or message us on WhatsApp.",
    call: "Call",
    message: "We’re sorry, our booking system is undergoing maintenance. Please check back soon.",
    home: "/", back: "Back to Reserve", menu: "View menu", pdf: "/menu.pdf",
    address: "3 9 Aprili Street, Tbilisi", language: "Language",
  },
  ka: {
    label: "დაჯავშნა",
    heading: "ონლაინ დაჯავშნა დროებით შეჩერებულია",
    intro: "მაგიდის დასაჯავშნად დაგვირეკეთ ან მოგვწერეთ WhatsApp-ზე.",
    call: "დარეკვა",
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
    .result-intro { max-width: 460px; text-wrap: balance; }
    .booking-contact { gap: 12px; margin-top: 26px; }
    .booking-contact a { gap: 9px; padding-inline: 16px; font-size: 15px; }
    .booking-contact .whatsapp { color: white; background: var(--ink); border-color: var(--ink); }
    .booking-contact .whatsapp:hover { background: #39433d; }
    .booking-links { margin-top: 14px; }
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
      <p class="result-intro">${t.intro}</p>
      <div class="result-actions booking-contact">
        <a class="primary-link" href="tel:+${digits}">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.4 2.1l-1.3 1.4a16 16 0 0 0 5.8 5.8l1.4-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z"/></svg>
          <span>${t.call} ${phone}</span>
        </a>
        <a class="primary-link whatsapp" href="https://wa.me/${digits}" target="_blank" rel="noopener noreferrer">
          <img src="/images/Digital_Glyph_White.svg" alt="" width="20" height="20">WhatsApp
        </a>
      </div>
      <div class="result-actions booking-links">
        <a class="text-link" href="${t.home}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>${t.back}</a>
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
