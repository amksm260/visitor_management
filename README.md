# AMI's Visitor Management Service

A lightweight, responsive web application built for managing visitors entering **AB Tower**—covering guest registration, instant printable gate passes, and real-time check-in/check-out logs.

---

## Pages

1. **`index.html` — Home**
   - 3-slide hero showcase that auto-advances every 4 seconds (with arrow, dash, keyboard, and touch swipe controls)
   - Live summary cards for Total Logged Visits, Currently Checked In, and Checked Out
   - Quick navigation cards for Visitor Entry, Pass Generation, and Visitor Logs

2. **`visitor-entry.html` — Visitor Entry & Gate Pass**
   - Registration form (Full Name, Mobile Number, Email Address, Host to Meet, Purpose of Visit) with live inline validation
   - Automatically generates a unique Pass ID (`AMI-YYYY-XXXX`) and digital visitor badge
   - Print-ready pass layout (`Print Pass` prints only the badge cleanly)

3. **`logs.html` — Visitor Logs**
   - Live searchable register (filter by visitor name, Pass ID, host, or phone number)
   - Status filter pills (`All`, `Checked In`, `Checked Out`)
   - One-click **Check Out** action that records exit time and updates live counters

4. **`about.html` — About**
   - Overview of the front-desk workflow (`Visitor Entry` → `Pass Issued` → `Exit & Logs`)

5. **`contact.html` — Contact Desk**
   - AB Tower reception desk location, hours, and contact email

---

## Project Structure

```text
Visitor Management System/
├── index.html
├── visitor-entry.html
├── logs.html
├── about.html
├── contact.html
├── README.md
├── css/
│   └── style.css        # Shared styles, Liquid Glass header, responsive & print CSS
├── js/
│   ├── app.js           # Shared state, header counter, logo effects, button SFX
│   ├── grainient.js     # WebGL2 interactive background gradient
│   ├── slider.js        # 3-slide Home hero controller
│   ├── crowd.js         # Footer walking crowd canvas animation
│   ├── sound.js         # Web Audio UI feedback sounds
│   ├── entry.js         # Visitor form validation & pass generator
│   └── logs.js          # Search, filtering & check-out handler
├── images/
│   ├── logo.svg         # Custom AMI's monogram emblem
│   └── workflow.svg     # 3-step visitor flow illustration
└── fonts/
    ├── Oranienbaum-Regular.ttf
    └── OFL.txt
```

---

## Running Locally

No build step or backend database is required.

1. Double-click **`index.html`** to open it directly in any modern browser, or serve the folder locally (e.g., VS Code **Live Server**).
2. Visitor records are stored in your browser via `localStorage` (`gatepass_visitors`), so check-ins, pass counts, and logs stay in sync across all pages.

---

## Uploading via FTP

1. Connect to your hosting server using an FTP client (such as **FileZilla**).
2. Upload all files and folders (`index.html`, `visitor-entry.html`, `logs.html`, `about.html`, `contact.html`, `css/`, `js/`, `images/`, `fonts/`) into your web root directory (`public_html/` or `htdocs/`).
3. Open your live domain URL to verify all 5 pages and assets load cleanly.
