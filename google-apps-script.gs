/**
 * yuvifitnessonline — Google Apps Script Webhook & Optional Templates API
 * ------------------------------------------------------------------------
 * Setup (takes ~2 minutes):
 * 1. Create a new Google Sheet with two tabs:
 *    - "Leads"     (headers: Timestamp, Type, Name, Email, Template Name, Format, Message, Source)
 *    - "Templates" (optional, if you want to manage templates in Google Sheets instead of templates.json)
 * 2. Open Extensions → Apps Script, delete any default code, and paste this file.
 * 3. Click Deploy → New deployment → Select type: "Web app"
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the generated Web App URL (.../exec) and paste it into CONFIG.webhookUrl in app.js
 */

const LEADS_SHEET_NAME = "Leads";
const TEMPLATES_SHEET_NAME = "Templates";

/**
 * Handles POST requests from the Download Modal & Contact Form.
 * Receives JSON sent as text/plain to avoid CORS preflight issues.
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(LEADS_SHEET_NAME);

    if (!sheet) {
      sheet = ss.insertSheet(LEADS_SHEET_NAME);
      sheet.appendRow([
        "Timestamp",
        "Type",
        "Name",
        "Email",
        "Template Name",
        "Format",
        "Message",
        "Source"
      ]);
      sheet.setFrozenRows(1);
    }

    sheet.appendRow([
      data.timestamp || new Date().toISOString(),
      data.type || "lead",
      data.name || "",
      data.email || "",
      data.templateName || "",
      data.format || "",
      data.message || "",
      data.source || ""
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * OPTIONAL: Serve rows from a "Templates" tab as JSON if you set
 * CONFIG.templatesEndpoint in app.js to this Web App URL.
 *
 * Suggested columns in Row 1 of "Templates":
 * id | name | format | categories | level | duration | daysPerWeek | popular |
 * shortDescription | features | downloadUrl | actionLabel | instructions | thumbnail
 *
 * Note:
 * - Separate multiple categories with commas (e.g., "Google Sheets, Push-Pull-Legs, Advanced")
 * - Separate multiple features with pipe symbols | (e.g., "Feature 1 | Feature 2 | Feature 3")
 */
function doGet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(TEMPLATES_SHEET_NAME);

  if (!sheet) {
    return ContentService
      .createTextOutput(JSON.stringify({ error: "Templates sheet not found" }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  const values = sheet.getDataRange().getValues();
  if (values.length < 2) {
    return ContentService
      .createTextOutput(JSON.stringify([]))
      .setMimeType(ContentService.MimeType.JSON);
  }

  const headers = values[0].map((h) => String(h).trim());
  const rows = values.slice(1)
    .filter((row) => row.some((cell) => cell !== ""))
    .map((row) => {
      const obj = {};
      headers.forEach((key, idx) => {
        obj[key] = row[idx];
      });
      return obj;
    });

  return ContentService
    .createTextOutput(JSON.stringify(rows))
    .setMimeType(ContentService.MimeType.JSON);
}
