// Browser checks for the patient/doctor/appointment modules (desktop + phone).
// Not part of the app build. Run against a LOCAL site and API only:
//   backend: uvicorn on 127.0.0.1:8010 (throttles off, PAYMENT_* set) · site: BACKEND_URL=http://127.0.0.1:8010 npx next start -p 3001
//   one-off: npm i --no-save playwright-core@1.60.0 (uses an installed Chrome for Testing; set EXE below)
//   node scripts/e2e-modules.mjs
import { chromium } from "playwright-core";
import os from "node:os";

const BASE = "http://127.0.0.1:3001";
const API = "http://127.0.0.1:8010";
const EXE = `${os.homedir()}/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const DOCTOR = { email: "seed.doctor009@example.com", password: "Doctor123!", id: 1600, name: "Adnan Hashmi" };
const PATIENT = { phone: "03005550005", password: "Patient123!" };
const SHOTS = process.env.SHOTS || "/tmp";
const results = [];
const consoleErrors = [];

function check(name, ok, detail = "") {
  results.push([name, !!ok]);
  console.log(`  [${ok ? "PASS" : "FAIL"}] ${name}${!ok && detail ? `  -> ${String(detail).slice(0, 300)}` : ""}`);
  return !!ok;
}

async function api(path, { method = "GET", token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function newPage(browser, phone) {
  const context = await browser.newContext(
    phone
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, geolocation: { latitude: 31.52, longitude: 74.35 }, permissions: ["geolocation"] }
      : { viewport: { width: 1366, height: 900 }, geolocation: { latitude: 31.52, longitude: 74.35 }, permissions: ["geolocation"] },
  );
  const page = await context.newPage();
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|tile\.openstreetmap|ERR_|favicon/.test(m.text())) consoleErrors.push(`${phone ? "phone" : "desktop"} ${page.url()} ${m.text().slice(0, 200)}`);
  });
  page.on("pageerror", (e) => consoleErrors.push(`${phone ? "phone" : "desktop"} ${page.url()} PAGEERROR ${e.message.slice(0, 200)}`));
  return { context, page };
}

async function noSideScroll(page, label) {
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  check(`${label}: no sideways scroll on a phone`, sw <= iw + 1, `${sw} > ${iw}`);
}

async function login(page, identifier, password) {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", identifier);
  await page.fill("#password", password);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
}

async function confirmDialog(page, label) {
  await page.waitForTimeout(600); // the dialog ignores clicks for 400 ms after it opens
  await page.getByRole("alertdialog").getByRole("button", { name: label, exact: true }).click();
}

async function main() {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  try {
    for (const phone of [false, true]) {
      const tag = phone ? "phone" : "desktop";
      console.log(`\n== ${tag}: discovery`);
      const { context, page } = await newPage(browser, phone);
      await page.goto(BASE);
      await page.getByRole("heading", { name: "Find the right doctor", exact: true }).waitFor();
      for (const t of ["By specialty", "By symptoms", "By disease", "By location", "By hospital", "By treatment", "By availability", "By doctor name"])
        check(`${tag} home: route "${t}"`, await page.getByRole("link", { name: new RegExp(t) }).count() > 0);
      await page.getByRole("heading", { name: "Find doctors by specialty" }).waitFor({ timeout: 15000 });
      check(`${tag} home: sections load (common symptoms, highly rated)`, (await page.getByRole("heading", { name: "Common symptoms" }).count()) > 0);
      await page.screenshot({ path: `${SHOTS}/${tag}-home.png`, fullPage: false });
      if (phone) await noSideScroll(page, "home");

      await page.fill("#doctor-search", "female dermatalogist in islamabad");
      await page.getByRole("button", { name: "Search" }).first().click();
      await page.waitForURL(/\/doctors\?/);
      await page.getByText(/doctors? found/).waitFor({ timeout: 15000 });
      const chips = await page.getByLabel("Active filters").innerText();
      check(`${tag} search bar: understood specialty, city, gender (misspelt)`, /Dermatologist/.test(chips) && /Islamabad/.test(chips) && /Female doctor/.test(chips), chips);
      await page.screenshot({ path: `${SHOTS}/${tag}-search.png` });
      if (phone) await noSideScroll(page, "search results");

      await page.goto(`${BASE}/doctors?symptom=chest-pain`);
      await page.getByRole("alert").filter({ hasText: "1122" }).waitFor({ timeout: 15000 });
      check(`${tag} emergency symptom shows urgent-care guidance`, true);
      check(`${tag} …and the not-a-diagnosis note`, (await page.getByText(/not a diagnosis/).count()) > 0);

      await page.goto(`${BASE}/doctors?type=clinic&city=Lahore&gender=female&sort=rating`);
      await page.getByText(/doctors? found/).waitFor({ timeout: 15000 });
      const first = await page.locator("main:visible").innerText();
      check(`${tag} filters combine (in-clinic, Lahore, female, rated)`, /doctors? found/.test(first) && /In-clinic/.test(first));

      await page.goto(`${BASE}/doctors?near=1`);
      await page.waitForURL(/lat=/, { timeout: 15000 });
      await page.getByText(/doctors? found/).waitFor({ timeout: 15000 });
      check(`${tag} near me: location used, sorted by distance`, /sort=distance/.test(page.url()) && (await page.getByText(/km away/).count()) > 0, page.url());
      await page.getByRole("button", { name: "Show on map" }).click();
      await page.locator(".leaflet-container").waitFor({ timeout: 15000 });
      check(`${tag} results on a map`, (await page.locator(".leaflet-interactive").count()) > 0);
      await page.screenshot({ path: `${SHOTS}/${tag}-near-map.png` });

      for (const [path, text] of [["/symptoms", "Fever"], ["/conditions", "Diabetes"], ["/treatments", "Root canal"], ["/specialties", "Cardiologist"]]) {
        await page.goto(`${BASE}${path}`);
        await page.getByRole("link", { name: new RegExp(text) }).first().waitFor({ timeout: 15000 });
        check(`${tag} ${path} lists ${text}`, true);
        if (phone) await noSideScroll(page, path);
      }
      await page.goto(`${BASE}/hospitals`);
      await page.getByRole("link", { name: "View doctors" }).first().waitFor({ timeout: 15000 });
      check(`${tag} hospitals directory`, true);
      await page.getByRole("link", { name: "View doctors" }).first().click();
      await page.waitForURL(/facility_id=/);
      await page.getByText(/doctors? found/).waitFor({ timeout: 15000 });
      check(`${tag} a hospital's doctors`, /Doctors at/.test(await page.getByRole("heading", { level: 1 }).innerText()), await page.getByRole("heading", { level: 1 }).innerText());

      await page.goto(`${BASE}/doctors/${DOCTOR.id}`);
      await page.getByRole("heading", { name: "Book an appointment" }).waitFor({ timeout: 15000 });
      const profileText = await page.locator("main:visible").innerText();
      check(`${tag} doctor profile: fees per way of consulting, clinics`, /Consultation fees/i.test(profileText) && /Clinics & hospitals/i.test(profileText) && /Video consultation/i.test(profileText), profileText.slice(0, 400));
      if (phone) await noSideScroll(page, "doctor profile");
      await context.close();
    }

    console.log("\n== phone sign-up, account");
    {
      const { context, page } = await newPage(browser, true);
      const number = `0300${Math.floor(1000000 + Math.random() * 8999999)}`;
      await page.goto(`${BASE}/register`);
      await page.fill("#phone", number);
      await page.fill("#password", "Browser123!");
      await page.fill("#confirm", "Browser123!");
      await page.click('button[type="submit"]');
      await page.waitForURL(/\/patient\/profile/, { timeout: 15000 });
      check("sign up with a mobile number only", true);
      await page.fill("#full_name", "Phone Browser Patient");
      await page.selectOption("#city", "Lahore");
      await page.getByRole("button", { name: "Save profile" }).click();
      await page.getByText("Profile saved.").waitFor();
      check("profile with city saved", true);
      await page.goto(`${BASE}/account`);
      await page.getByText(number.replace(/^0/, "+92")).waitFor({ timeout: 15000 });
      check("account page shows the sign-in number", true);
      await noSideScroll(page, "account");
      await page.getByRole("button", { name: /add the doctor role/ }).click();
      await confirmDialog(page, "Add the doctor role");
      await page.waitForURL(/\/doctor\/profile/, { timeout: 15000 });
      check("become a doctor from the account page → doctor profile", true);
      await page.getByRole("combobox", { name: "Switch view" }).first().waitFor({ timeout: 10000 }).catch(() => {});
      await context.close();
    }

    console.log("\n== booking an online consultation and paying (desktop)");
    let appointmentId = null;
    {
      const { context, page } = await newPage(browser, false);
      await login(page, PATIENT.phone, PATIENT.password);
      check("sign in with a mobile number", /\/patient/.test(page.url()), page.url());
      await page.goto(`${BASE}/doctors/${DOCTOR.id}`);
      await page.getByRole("heading", { name: "Book an appointment" }).waitFor({ timeout: 15000 });
      await page.getByText("Video consultation", { exact: false }).first();
      await page.locator('label:has-text("Video consultation") input[type="radio"]').check();
      // Pick a time slot (the day chips above the slots also use aria-pressed).
      await page.getByRole("group", { name: "Choose a time" }).locator('button[aria-pressed="false"]').first().click();
      await page.fill("#notes", "Rash for two weeks");
      await page.getByRole("button", { name: "Review booking" }).click();
      const dialog = page.getByRole("alertdialog");
      await dialog.waitFor();
      const summary = await dialog.innerText();
      check("review shows type, fee and payment to MedConnect", /Video consultation/.test(summary) && /to MedConnect/.test(summary) && /Fee/.test(summary), summary);
      await page.screenshot({ path: `${SHOTS}/desktop-review.png` });
      await confirmDialog(page, "Confirm booking");
      await page.waitForURL(/\/patient\?booked=/, { timeout: 15000 });
      appointmentId = Number(new URL(page.url()).searchParams.get("booked"));
      check("booked → My appointments", appointmentId > 0);
      await page.getByRole("tab", { name: /Awaiting confirmation/ }).click();
      const card = page.locator(`#appointment-${appointmentId}`);
      await card.waitFor();
      await page.locator(`#ref-${appointmentId}`).fill("JC123456789");
      // Scoped to this appointment: other bookings may be waiting for a payment too.
      const payCard = page.locator(`#appointment-${appointmentId}`);
      await payCard.getByRole("button", { name: /I've paid/ }).click();
      await payCard.getByText(/MedConnect is checking your/).waitFor({ timeout: 10000 });
      check("report the online payment: being checked", true);
      await page.screenshot({ path: `${SHOTS}/desktop-payment.png` });
      await context.close();
    }

    console.log("\n== doctor: dashboard, offer another time, practices (desktop)");
    {
      const { context, page } = await newPage(browser, false);
      await login(page, DOCTOR.email, DOCTOR.password);
      await page.goto(`${BASE}/doctor`);
      const row = page.locator(`#appointment-${appointmentId}`);
      await row.waitFor({ timeout: 20000 });
      const rowText = await row.innerText();
      check("dashboard row: type, fee, payment status", /Video/.test(rowText) && /Rs/.test(rowText) && /Payment being checked/.test(rowText), rowText);
      await row.getByRole("button", { name: "Offer another time" }).click();
      const dlg = page.getByRole("dialog");
      await dlg.waitFor();
      await dlg.getByRole("group", { name: "Free times" }).locator('button[aria-pressed="false"]').first().click();
      await dlg.getByRole("button", { name: "Offer this time" }).click();
      await confirmDialog(page, "Offer this time");
      await row.getByTestId("move-offer").waitFor({ timeout: 10000 });
      check("the doctor offers another time (the request is accepted too)", /Confirmed/.test(await row.innerText()));
      await page.goto(`${BASE}/doctor/practices`);
      await page.getByRole("heading", { name: "Clinics & fees" }).waitFor();
      await page.getByRole("heading", { name: "Online consultations" }).waitFor({ timeout: 15000 }).catch(() => {});
      check("Clinics & fees lists the online practice and clinics", (await page.getByRole("heading", { name: "Online consultations" }).count()) > 0);
      await page.getByRole("button", { name: "A clinic or hospital" }).click();
      const clinicName = `Browser Test Clinic ${Date.now() % 100000}`;
      await page.fill("#f-q", clinicName);
      await page.getByRole("button", { name: /not listed — add a new/ }).click();
      await page.selectOption("#nf-city", "Lahore");
      await page.fill("#nf-area", "Gulberg");
      await page.locator(".leaflet-container").click({ position: { x: 150, y: 120 } });
      await page.fill("#c-fee", "2500");
      await page.getByRole("button", { name: "Add this clinic" }).click();
      await page.getByText("Clinic added. Now set its hours.").waitFor({ timeout: 15000 });
      await page.getByRole("heading", { name: clinicName }).waitFor({ timeout: 15000 }).catch(() => {}); // the list reloads after the note
      check("add a new clinic with a map pin", (await page.getByRole("heading", { name: clinicName }).count()) > 0);
      await page.screenshot({ path: `${SHOTS}/desktop-practices.png` });
      await page.goto(`${BASE}/doctor/availability`);
      await page.getByRole("tablist", { name: "Whose hours" }).waitFor({ timeout: 15000 }).catch(() => {});
      await page.screenshot({ path: `${SHOTS}/desktop-availability.png` });
      check("availability: hours per place (tabs)", (await page.getByRole("tablist", { name: "Whose hours" }).count()) > 0);
      await page.goto(`${BASE}/doctor/payments`);
      await page.getByText("Online fees MedConnect holds for you").waitFor();
      check("payments page", true);
      await context.close();
      // Switch off the test clinic so repeated runs don't hit the 10-clinic limit.
      const dtokClean = (await api("/auth/login", { method: "POST", body: { identifier: DOCTOR.email, password: DOCTOR.password } })).json.access_token;
      const added = ((await api("/doctors/me/practices", { token: dtokClean })).json ?? []).filter((p) => p.facility?.name === clinicName);
      for (const p of added) await api(`/doctors/me/practices/${p.id}`, { method: "PATCH", token: dtokClean, body: { is_active: false } });
    }

    console.log("\n== patient answers the offer (phone)");
    {
      const { context, page } = await newPage(browser, true);
      await login(page, PATIENT.phone, PATIENT.password);
      await page.goto(`${BASE}/patient?appointment=${appointmentId}`);
      const card = page.locator(`#appointment-${appointmentId}`);
      await card.waitFor({ timeout: 15000 });
      await card.getByRole("button", { name: "Take the new time" }).click();
      await confirmDialog(page, "Take the new time");
      await page.waitForTimeout(1500);
      check("patient takes the doctor's new time", /Rescheduled/.test(await card.innerText()), await card.innerText());
      await noSideScroll(page, "my appointments");
      await page.screenshot({ path: `${SHOTS}/phone-appointments.png`, fullPage: true });
      await context.close();
    }

    console.log("\n== assistant (desktop)");
    {
      const dtok = (await api("/auth/login", { method: "POST", body: { identifier: DOCTOR.email, password: DOCTOR.password } })).json.access_token;
      const email = `browser.assistant.${Date.now()}@test.com`;
      await api("/auth/register", { method: "POST", body: { email, password: "Assist123!", role: "patient" } });
      const inv = await api("/doctors/me/assistants", { method: "POST", token: dtok, body: { email, name: "Front desk" } });
      check("doctor invites an assistant", inv.status === 201, JSON.stringify(inv.json));
      const { context, page } = await newPage(browser, false);
      await login(page, email, "Assist123!");
      await page.goto(`${BASE}/account`);
      await page.getByRole("button", { name: "Accept" }).click();
      await page.getByRole("button", { name: "Work as their assistant" }).click();
      await page.waitForURL(/\/doctor$/, { timeout: 15000 });
      await page.getByRole("heading", { name: /Appointments · / }).waitFor({ timeout: 15000 });
      check("assistant view: the doctor's appointments", true);
      check("…without medical links", (await page.getByRole("link", { name: "Patient history" }).count()) === 0);
      await page.goto(`${BASE}/doctor/profile`);
      check("…the doctor's profile page is refused", (await page.getByText("Only the doctor can open this page").count()) > 0);
      await page.screenshot({ path: `${SHOTS}/desktop-assistant.png` });
      await context.close();
      // Remove the test assistant so repeated runs don't hit the 10-assistant limit.
      if (inv.json?.id) await api(`/doctors/me/assistants/${inv.json.id}`, { method: "DELETE", token: dtok });
    }
  } finally {
    await browser.close();
  }
  console.log(`\nconsole errors: ${consoleErrors.length}`);
  for (const e of consoleErrors.slice(0, 15)) console.log("  ", e);
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} browser checks passed`);
  for (const [n] of failed) console.log(`  FAILED: ${n}`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
