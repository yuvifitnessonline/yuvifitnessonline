# yuvifitnessonline

A modern, fast, mobile-first fitness and workout template website built with clean HTML, CSS, and vanilla JavaScript — zero frameworks, zero build step, ready for **GitHub Pages**, Netlify, or Cloudflare Pages.

## Features
- **Sticky Navigation Bar** with smooth scrolling, active link highlighting, and accessible mobile hamburger menu
- **Hero Section** with a live-styled spreadsheet preview card and primary CTA
- **Filterable Template Library** powered by `templates.json` (or an optional Google Sheets JSON endpoint)
  - Tabs: `All`, `Google Sheets`, `Excel`, `PDF`, `Push-Pull-Legs`, `3-Day Split`, `Beginner`, `Advanced`
  - Instant debounced keyword search
  - Crisp built-in spreadsheet/PDF preview thumbnails (or custom image via `"thumbnail"`)
- **Email-Gated Download Modal** that validates Name & Email, sends leads to a configurable Google Apps Script webhook, and immediately reveals the direct download / "Make a Copy" link
- **Fitness Guides / Blog Section** powered by `guides.json` with a distraction-free article reader modal and linked template CTAs
- **FAQ Accordion**, Contact Form, Privacy Policy & Terms modals, and full SEO metadata (Open Graph + JSON-LD `WebSite` & `FAQPage` schema)

## Project Structure
```text
yuvifitnessonline/
├── index.html             # Main semantic HTML & SEO metadata
├── styles.css             # Mobile-first Kadence-style design system
├── app.js                 # Filtering, search, modals, webhook logic
├── templates.json         # Add/edit workout templates here
├── guides.json            # Add/edit fitness guides here
├── google-apps-script.gs  # Copy-paste Google Sheets webhook backend
├── assets/favicon.svg     # Brand favicon
├── robots.txt
├── sitemap.xml
└── README.md
```

## Quick Setup

### 1. Preview Locally
Run any lightweight static server in this folder (so `fetch('templates.json')` works cleanly):
```bash
# Python
python -m http.server 8080

# OR Node
npx serve .
```
Open `http://localhost:8080` in your browser.

### 2. Connect Google Apps Script (Lead Capture)
1. Create a Google Sheet and open **Extensions → Apps Script**.
2. Paste the contents of [`google-apps-script.gs`](google-apps-script.gs).
3. Click **Deploy → New deployment → Web app**:
   - **Execute as**: Me
   - **Who has access**: Anyone
4. Copy the `/exec` URL and paste it into `CONFIG.webhookUrl` at the top of [`app.js`](app.js):
   ```js
   const CONFIG = {
     brandName: "yuvifitnessonline",
     contactEmail: "hello@yuvifitnessonline.com",
     templatesEndpoint: "templates.json",
     guidesEndpoint: "guides.json",
     webhookUrl: "https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec",
   };
   ```

### 3. Add or Update Workout Templates
Edit [`templates.json`](templates.json) and add a new object with `name`, `format`, `categories`, `shortDescription`, `features`, and `downloadUrl`.

> Tip: For Google Sheets "Make a Copy" links, replace `/edit...` at the end of your Google Sheet URL with `/copy`.

Alternatively, create a `Templates` tab inside your Google Sheet using the headers documented inside `google-apps-script.gs`, and set `CONFIG.templatesEndpoint` to your Web App URL.

### 4. Deploy Free on GitHub Pages
1. Push all files to a public GitHub repository (e.g., `yuvifitnessonline`).
2. Go to **Settings → Pages → Build and deployment**.
3. Select **Deploy from a branch** → `main` / `/ (root)` → **Save**.
4. Update the placeholder domain `yuvifitnessonline.com` in `index.html`, `robots.txt`, and `sitemap.xml` once your live URL is ready.
