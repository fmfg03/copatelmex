/**
 * VITE_SUPABASE_URL=http://127.0.0.1:4175 VITE_SUPABASE_PUBLISHABLE_KEY=fixture-public-key npm run build
 * PLAYWRIGHT_MODULE_PATH=/path/to/playwright-core/index.mjs node tests/national-multimedia-browser.mjs
 *
 * Serve the built app and a mocked Supabase entirely through Chromium request interception.
 */
import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const modulePath = process.env.PLAYWRIGHT_MODULE_PATH;
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : "playwright-core");
const origin = "http://127.0.0.1:4175";
const dist = fileURLToPath(new URL("../dist", import.meta.url));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQ9WsEAAF4AO3S/A+0AAAAAElFTkSuQmCC", "base64");
const id = (number) => `12345678-1234-1234-1234-${String(number).padStart(12, "0")}`;
const category = { id: id(50), name: "Femenil" };
const photo = (number, title, photo_date, is_national_phase = true) => ({
  id: id(number), title, photo_date, is_national_phase, created_at: `${photo_date}T18:00:00Z`,
  image_url: `${origin}/fixture/${number}.png`, description: null, category_id: category.id, categories: { name: category.name },
});
const video = (number, title, created_at) => ({
  id: id(number), title, created_at, is_national_phase: true, description: null, category_id: null,
  video_url: "https://www.youtube.com/watch?v=fixture-video", thumbnail_url: null, video_type: "summary",
});
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH });

async function fixture({ width = 1280, role = null } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: 900 }, reducedMotion: "reduce", serviceWorkers: "block",
  });
  context.setDefaultTimeout(7500);
  const user = { id: id(100), aud: "authenticated", role: "authenticated", email: "fixture@example.test" };
  if (role) {
    await context.addInitScript(({ user }) => localStorage.setItem("sb-127-auth-token", JSON.stringify({
      access_token: "fixture-session", refresh_token: "fixture-refresh", expires_at: Math.floor(Date.now() / 1000) + 3600, user,
    })), { user });
  }

  const data = {
    gallery_photos: [
      photo(1, "Foto más reciente", "2026-12-01"),
      photo(2, "Foto del partido", "2026-11-29"),
      photo(3, "Foto de equipos", "2026-11-28"),
      photo(4, "Foto anterior", "2026-11-27"),
      photo(5, "Foto estatal", "2026-12-02", false),
      photo(6, "Otra foto", "2026-11-26"),
    ],
    featured_videos: [video(7, "Resumen de la jornada", "2026-11-30T12:00:00Z")],
    categories: [category],
    user_roles: role ? [{ role }] : [],
  };
  const apiCalls = [];
  let newId = 90;
  let failHome = false;
  await context.routeWebSocket("**/*", (socket) => socket.close());
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if (url.origin === "https://www.youtube.com") return route.fulfill({ body: "Video de prueba" });
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/auth/v1/user") return route.fulfill({ json: user });
    if (url.pathname.startsWith("/fixture/") || url.pathname.startsWith("/storage/v1/object/public/")) {
      return route.fulfill({ contentType: "image/png", body: png });
    }
    if (url.pathname.startsWith("/storage/v1/object/")) return route.fulfill({ json: {} });

    if (url.pathname.startsWith("/rest/v1/")) {
      const table = url.pathname.split("/").at(-1);
      const params = url.searchParams;
      const body = method === "POST" || method === "PATCH" ? request.postDataJSON() : undefined;
      apiCalls.push({ table, method, params, body });
      data[table] ??= [];
      if (failHome && table === "featured_videos" && params.has("is_national_phase")) {
        return route.fulfill({ status: 500, json: { message: "Falla de prueba" } });
      }
      if (method === "POST") {
        data[table].push({ id: id(newId++), created_at: "2026-12-02T00:00:00Z", ...body });
        return route.fulfill({ status: 201 });
      }
      if (method === "PATCH") {
        const row = role === "admin" && data[table].find((item) => params.get("id") === `eq.${item.id}`);
        const single = request.headers().accept?.includes("vnd.pgrst.object");
        if (!row) {
          return single
            ? route.fulfill({ status: 406, json: { code: "PGRST116", message: "Expected exactly one updated row" } })
            : route.fulfill({ status: 204 });
        }
        Object.assign(row, body);
        return single ? route.fulfill({ json: { id: row.id } }) : route.fulfill({ status: 204 });
      }
      const rows = data[table].filter((row) =>
        (!params.has("is_national_phase") || params.get("is_national_phase") === `eq.${row.is_national_phase}`) &&
        (!params.has("id") || params.get("id") === `eq.${row.id}`));
      const order = (params.get("order") ?? "").split(",").filter(Boolean);
      rows.sort((a, b) => {
        for (const column of order) {
          const [key, direction] = column.split(".");
          const cmp = String(a[key] ?? "").localeCompare(String(b[key] ?? ""));
          if (cmp) return direction === "desc" ? -cmp : cmp;
        }
        return 0;
      });
      const result = rows.slice(0, params.has("limit") ? Number(params.get("limit")) : undefined);
      return route.fulfill({ json: request.headers().accept?.includes("vnd.pgrst.object") ? result[0] ?? null : result });
    }

    const file = resolve(dist, `.${url.pathname}`);
    if (file.startsWith(dist + sep)) {
      try {
        await access(file);
        return await route.fulfill({ path: file });
      } catch {
        if (url.pathname.includes(".")) return route.fulfill({ status: 404 });
      }
    }
    return route.fulfill({ path: resolve(dist, "index.html") });
  });
  return { context, page: await context.newPage(), data, apiCalls, failHome: () => { failHome = true; } };
}

async function publicJourney(width) {
  const { context, page, apiCalls } = await fixture({ width });
  try {
    await page.goto(origin);
    const section = page.getByRole("region", { name: "Multimedia de la Fase Nacional" });
    await section.waitFor();
    const headings = await section.getByRole("heading", { level: 3 }).allTextContents();
    assert.deepEqual(headings, ["Foto más reciente", "Resumen de la jornada", "Foto del partido", "Foto de equipos"]);
    assert.deepEqual(apiCalls.filter(({ params }) => params.get("is_national_phase") === "eq.true")
      .map(({ table, params }) => [table, params.get("limit")]).sort(), [["featured_videos", "4"], ["gallery_photos", "4"]]);
    assert.ok(await section.evaluate((element) => {
      const news = Array.from(document.querySelectorAll("h2")).find((heading) => heading.textContent === "Lo Último del Torneo");
      return news?.closest("section")?.nextElementSibling === element && element.getBoundingClientRect().right <= innerWidth;
    }));

    await section.getByRole("link", { name: /Foto del partido/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("img", { name: "Foto del partido" }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("pieza"), id(2));
    assert.ok(apiCalls.some(({ table, params }) => table === "gallery_photos" && params.get("id") === `eq.${id(2)}`));
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Medios y Multimedia");
    await page.goBack();

    await section.getByRole("link", { name: /Resumen de la jornada/ }).click();
    await dialog.getByRole("heading", { name: "Resumen de la jornada" }).waitFor();
    assert.equal(await dialog.locator("iframe").getAttribute("src"), "https://www.youtube.com/embed/fixture-video?rel=0");
    assert.equal(await dialog.getByRole("link", { name: "Abrir video original" }).getAttribute("href"),
      "https://www.youtube.com/watch?v=fixture-video");
    await page.reload();
    await dialog.getByRole("heading", { name: "Resumen de la jornada" }).waitFor();
    await page.goto(`${origin}/media?tipo=video&pieza=${id(70)}`);
    await dialog.getByText("Esta pieza ya no está disponible.").waitFor();

    await page.goto(origin);
    await section.getByRole("link", { name: "Ver toda la multimedia" }).click();
    await page.getByRole("tab", { name: "Galería de Fotos" }).waitFor();
    await page.getByRole("heading", { name: "Foto estatal", exact: true }).waitFor();
    console.log(`PASS home and exact media navigation at ${width}px`);
  } finally {
    await context.close();
  }
}

async function fallbackJourney() {
  const { context, page, data, failHome } = await fixture();
  const section = page.getByRole("region", { name: "Multimedia de la Fase Nacional" });
  async function checkHidden(navigate, videoStatus) {
    const responses = ["gallery_photos", "featured_videos"].map((table) => page.waitForResponse((response) => {
      const { pathname, searchParams } = new URL(response.url());
      return pathname === `/rest/v1/${table}` && searchParams.get("is_national_phase") === "eq.true";
    }));
    await navigate();
    const [photos, videos] = await Promise.all(responses);
    assert.equal(photos.status(), 200);
    assert.equal(videos.status(), videoStatus);
    await Promise.all([photos.finished(), videos.finished()]);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await section.count(), 0);
    await page.getByRole("heading", { name: "Lo Último del Torneo" }).waitFor();
  }

  try {
    for (const row of [...data.gallery_photos, ...data.featured_videos]) row.is_national_phase = false;
    await checkHidden(() => page.goto(origin), 200);
    data.gallery_photos[0].is_national_phase = true;
    await page.reload();
    await section.getByRole("heading", { name: "Foto más reciente" }).waitFor();
    assert.equal(await section.getByRole("heading", { level: 3 }).count(), 1);
    failHome();
    await checkHidden(() => page.reload(), 500);
    console.log("PASS empty, single result and failed query");
  } finally {
    await context.close();
  }
}

async function adminJourney() {
  const { context, page, data, apiCalls } = await fixture({ role: "admin" });
  const dialog = page.getByRole("dialog");
  const national = dialog.getByRole("checkbox", { name: "Fase Nacional" });
  const file = (name) => ({ name: `${name}.png`, mimeType: "image/png", buffer: png });
  const edit = (name) => page.locator("div.rounded-lg.border.overflow-hidden")
    .filter({ has: page.getByRole("heading", { name, exact: true }) }).getByRole("button", { name: "Editar" });
  try {
    await page.goto(origin + "/admin");
    await page.getByRole("tab", { name: "Multimedia", exact: true }).click();
    await edit("Foto estatal").click();
    assert.equal(await national.isChecked(), false);
    await national.check();
    await dialog.getByRole("button", { name: "Guardar foto" }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(data.gallery_photos.find(({ id: itemId }) => itemId === id(5)).is_national_phase, true);
    assert.equal(apiCalls.find(({ method }) => method === "PATCH").body.category_id, category.id);

    await edit("Foto estatal").click();
    assert.equal(await national.isChecked(), true);
    await national.uncheck();
    await dialog.getByRole("button", { name: "Guardar foto" }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(data.gallery_photos.find(({ id: itemId }) => itemId === id(5)).is_national_phase, false);

    await page.getByRole("button", { name: "Agregar foto" }).click();
    assert.equal(await national.isChecked(), false);
    await national.check();
    await dialog.getByLabel("Título").fill("Foto individual");
    await dialog.getByLabel("Imagen", { exact: true }).setInputFiles(file("individual"));
    await dialog.getByRole("button", { name: "Guardar foto" }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(data.gallery_photos.find(({ title }) => title === "Foto individual").is_national_phase, true);

    await page.getByRole("button", { name: "Carga masiva" }).click();
    assert.equal(await national.isChecked(), false);
    await national.check();
    await dialog.getByLabel("Seleccionar imágenes").setInputFiles([file("lote-uno"), file("lote-dos")]);
    const lotTitles = await dialog.getByLabel("Título", { exact: true }).evaluateAll((fields) => fields.map((field) => field.value));
    await dialog.getByRole("button", { name: "Subir lote" }).click();
    await dialog.waitFor({ state: "hidden" });
    const batch = data.gallery_photos.filter(({ title }) => lotTitles.includes(title));
    assert.equal(batch.length, 2);
    assert.ok(batch.every(({ is_national_phase }) => is_national_phase));

    await page.getByRole("tab", { name: "Videos", exact: true }).click();
    await edit("Resumen de la jornada").click();
    assert.equal(await national.isChecked(), true);
    await national.uncheck();
    await dialog.getByRole("button", { name: "Guardar video" }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(data.featured_videos[0].is_national_phase, false);

    await page.getByRole("tab", { name: "Videos", exact: true }).click();
    await page.getByRole("button", { name: "Agregar video" }).click();
    assert.equal(await national.isChecked(), false);
    await national.check();
    await dialog.getByLabel("Título", { exact: true }).fill("Video individual");
    await dialog.getByRole("combobox").filter({ hasText: "Subir archivo MP4/MOV" }).click();
    await page.getByRole("option", { name: "Pegar URL externa" }).click();
    await dialog.getByLabel("URL de YouTube o Vimeo").fill("https://www.youtube.com/watch?v=fixture-new-video");
    await dialog.getByRole("button", { name: "Guardar video" }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(data.featured_videos.find(({ title }) => title === "Video individual").is_national_phase, true);

    await page.goto(origin);
    const section = page.getByRole("region", { name: "Multimedia de la Fase Nacional" });
    await section.getByRole("heading", { name: "Video individual" }).waitFor();
    assert.equal(await section.getByRole("heading", { name: "Resumen de la jornada" }).count(), 0);
    console.log("PASS admin photo, bulk upload and video create/edit");
  } finally {
    await context.close();
  }
}

async function deniedEditJourney() {
  const { context, page, data } = await fixture({ role: "moderator" });
  const dialog = page.getByRole("dialog");
  try {
    await page.goto(origin + "/admin");
    await page.getByRole("tab", { name: "Multimedia", exact: true }).click();
    const photoCard = page.locator("div.rounded-lg.border.overflow-hidden")
      .filter({ has: page.getByRole("heading", { name: "Foto estatal", exact: true }) });
    await photoCard.getByRole("button", { name: "Editar" }).click();
    await dialog.getByRole("checkbox", { name: "Fase Nacional" }).check();
    await dialog.getByRole("button", { name: "Guardar foto" }).click();
    await page.getByText("No se pudo guardar la foto", { exact: true }).waitFor();
    assert.ok(await dialog.isVisible());
    assert.equal(data.gallery_photos.find(({ title }) => title === "Foto estatal").is_national_phase, false);
    console.log("PASS denied moderator edit reports failure");
  } finally {
    await context.close();
  }
}

try {
  await publicJourney(1280);
  await publicJourney(390);
  await fallbackJourney();
  await adminJourney();
  await deniedEditJourney();
} finally {
  await browser.close();
}
