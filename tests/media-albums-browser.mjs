/** Mocked acceptance. Start: ./node_modules/.bin/vite --config tests/vite.champions.config.mjs
 * Run: PLAYWRIGHT_MODULE_PATH=/path/to/playwright-core/index.mjs node tests/media-albums-browser.mjs
 * The existing test config provides an inert Supabase URL. All API requests are intercepted.
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const playwrightPath = process.env.PLAYWRIGHT_MODULE_PATH;
const { chromium } = await import(playwrightPath ? pathToFileURL(playwrightPath).href : 'playwright-core');
const base = new URL(process.env.ACCEPTANCE_BASE_URL || 'http://127.0.0.1:4174/');
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});
const mockApi = 'https://champions.example.test';
const photoFile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQ9WsEAAF4AO3S/A+0AAAAAElFTkSuQmCC', 'base64');
const user = {
  id: '11111111-1111-4111-8111-111111111111',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'acceptance@example.test',
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const categories = ['FEMENIL', 'JUVENIL', 'VARONIL'];
const created_at = '2026-11-28T16:00:00Z';

function photo(id, album_id, title) {
  return {
    id, album_id, title, created_at, photo_date: '2026-11-28',
    image_url: mockApi + '/storage/v1/object/public/gallery-media/photos/' + id + '.png',
    category_id: null, description: null,
  };
}

function seed({ longAlbum = false } = {}) {
  const albums = [
    { id: 'f-recepcion', category: 'femenil', title: 'Recepción de equipos', album_date: '2026-11-27', created_at },
    { id: 'f-jornada', category: 'femenil', title: 'Jornada 1', album_date: '2026-11-28', created_at },
    { id: 'f-empty', category: 'femenil', title: 'Álbum sin fotos', album_date: '2026-11-29', created_at },
    { id: 'j-jornada', category: 'juvenil', title: 'Jornada 1 Juvenil', album_date: '2026-11-28', created_at },
  ];
  const photos = [
    photo('000', 'f-jornada', 'Partido inaugural'),
    photo('101', 'f-recepcion', 'Llegada de equipos'),
    photo('102', 'j-jornada', 'Partido Juvenil'),
    photo('103', null, 'Foto anterior a los álbumes'),
  ];
  if (longAlbum) {
    for (let index = 1; index <= 140; index++) {
      photos.push(photo(String(index).padStart(4, '0'), 'f-jornada', 'Foto ' + index));
    }
  }
  const videos = [{
    id: 'original-video', title: 'Video existente', video_url: 'https://example.test/video.mp4',
    created_at, video_type: 'highlight', categories: null,
  }];
  return { albums, photos, videos };
}

function homeSeed() {
  const { albums, photos } = seed();
  const juvenile = albums.find(album => album.id === 'j-jornada');
  juvenile.id = '22222222-2222-4222-8222-222222222222';
  juvenile.album_date = '2026-11-25';
  const nationalPhoto = photos.find(item => item.album_id === 'j-jornada');
  Object.assign(nationalPhoto, { album_id: juvenile.id, is_national_phase: true });
  const loosePhoto = photos.find(item => item.album_id === null);
  Object.assign(loosePhoto, { id: '33333333-3333-4333-8333-333333333333', is_national_phase: true });
  const videos = [
    { title: 'Video nacional', id: '44444444-4444-4444-8444-444444444444', is_national_phase: true, created_at },
    ...[1, 2, 3].map(index => ({
      id: String(index),
      title: 'Video reciente ' + index,
      is_national_phase: false,
      created_at: new Date(Date.UTC(2026, 11, index)).toISOString(),
    })),
  ].map(video => ({
    ...video,
    video_url: mockApi + '/fixture-playback.mp4',
    thumbnail_url: mockApi + '/storage/v1/object/public/gallery-media/photos/101.png',
  }));
  return { albums, photos, videos };
}

function filterAndSort(rows, params, prefix = '') {
  for (const [key, value] of params) {
    if (!key.startsWith(prefix)) continue;
    const column = key.slice(prefix.length);
    if (column.includes('.')) continue;
    if (value.startsWith('eq.')) rows = rows.filter(row => String(row[column]) === value.slice(3));
    if (value === 'is.null') rows = rows.filter(row => row[column] === null);
  }
  const order = (params.get(prefix + 'order') || '').split(',').filter(Boolean);
  return [...rows].sort((left, right) => {
    for (const item of order) {
      const [column, direction] = item.split('.');
      const comparison = String(left[column] ?? '').localeCompare(String(right[column] ?? ''));
      if (comparison) return direction === 'desc' ? -comparison : comparison;
    }
    return 0;
  });
}

async function fixture({
  data = seed(),
  role = null,
  width = 1440,
  failPublicAlbums = false,
  failVideoReads = false,
  failPhotoResponse = false,
} = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'America/Mexico_City' });
  const requests = [];
  const storagePaths = new Set();
  let failPhotoOnce = failPhotoResponse;
  let blockAlbumReads = failPublicAlbums;
  let blockVideoReads = failVideoReads;
  const errors = [];
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === base.origin) return route.continue();
    if (['www.youtube.com', 'player.vimeo.com'].includes(url.hostname)) {
      return route.fulfill({ contentType: 'text/html', body: '<title>Reproductor de prueba</title>' });
    }
    if (url.origin !== mockApi) return route.abort();
    const method = request.method();
    const query = url.searchParams;
    const headers = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Content-Range' };
    const json = (body, status = 200, extraHeaders = {}) => route.fulfill({
      status, contentType: 'application/json', headers: { ...headers, ...extraHeaders }, body: JSON.stringify(body),
    });
    const single = request.headers().accept?.includes('vnd.pgrst.object');
    if (method === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          ...headers,
          'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
          'access-control-allow-headers': request.headers()['access-control-request-headers'] || '*',
        },
      });
    }
    if (url.pathname === '/auth/v1/user') return json(user);
    if (url.pathname === '/fixture-file.mp4') return route.fulfill({ status: 404 });
    if (url.pathname === '/fixture-playback.mp4') {
      const response = await route.fetch({ url: new URL('ctt-promo-26.mp4', base).href });
      return route.fulfill({ response, headers: { ...response.headers(), ...headers } });
    }
    if (url.pathname.startsWith('/storage/v1/object/public/')) {
      if (url.pathname.endsWith('/000.png') || url.pathname.endsWith('/101.png')) {
        const [width, height] = url.pathname.endsWith('/000.png') ? [1200, 800] : [800, 1200];
        const body = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="green"/></svg>`;
        return route.fulfill({ contentType: 'image/svg+xml', body, headers });
      }
      return route.fulfill({ contentType: 'image/png', body: photoFile, headers });
    }
    if (url.pathname.startsWith('/storage/v1/object/')) {
      requests.push({ table: 'storage', method, path: url.pathname });
      storagePaths.add(url.pathname);
      return json({ Key: url.pathname });
    }

    const table = url.pathname.split('/rest/v1/')[1];
    if (!table) return json({});
    const prefer = request.headers().prefer || '';
    const body = method === 'POST' ? request.postDataJSON() : null;
    requests.push({ table, method, query: Object.fromEntries(query), body, prefer });
    if (table === 'user_roles') {
      return json(single ? (role ? { role } : null) : (role ? [{ role }] : []));
    }
    if (table === 'featured_videos') {
      if (blockVideoReads) return json({ code: 'XX000', message: 'Error de videos simulado' }, 500);
      const start = Number(query.get('offset') ?? 0);
      const limit = Number(query.get('limit') ?? 1000);
      return json(filterAndSort(data.videos, query).slice(start, start + limit));
    }
    if (table === 'live_streams') {
      return json([{
        id: 'original-stream', title: 'Transmisión existente', platform: 'youtube', scheduled_time: created_at,
        status: 'scheduled', stream_url: 'https://example.test/stream', created_at,
      }]);
    }
    if (table !== 'media_albums' && table !== 'gallery_photos') return json([]);
    const collection = table === 'media_albums' ? data.albums : data.photos;
    if (method === 'POST') {
      if (role !== 'admin') return json({ code: '42501', message: 'Escritura reservada a administradores' }, 403);
      const saved = [];
      for (const row of [body].flat()) {
        const existing = collection.find(record => record.id === row.id);
        if (existing && !prefer.includes('resolution=ignore-duplicates')) {
          return json({ code: '23505', message: 'Identificador duplicado' }, 409);
        }
        if (existing) continue;
        const record = { ...(table === 'gallery_photos' ? { id: 'generated-' + collection.length } : {}), ...row, created_at };
        collection.push(record);
        saved.push(record);
        if (table === 'gallery_photos' && row.title === 'Reintento' && failPhotoOnce) {
          failPhotoOnce = false;
          return json({ code: 'XX000', message: 'Conexión interrumpida después de guardar' }, 500);
        }
      }
      if (prefer.includes('return=representation')) return json(single ? saved[0] ?? null : saved, 201);
      return route.fulfill({ status: 201, body: '', headers });
    }
    if (table === 'media_albums' && blockAlbumReads) {
      return json({ code: 'XX000', message: 'Error de consulta simulado' }, 500);
    }
    let rows = filterAndSort(collection, query);
    if (table === 'media_albums') {
      const nestedSelect = query.get('select')?.includes('gallery_photos');
      rows = rows.flatMap(album => {
        const linked = filterAndSort(data.photos.filter(row => row.album_id === album.id), query, 'gallery_photos.');
        if (!linked.length && (role !== 'admin' || query.get('select')?.includes('!inner'))) return [];
        if (!nestedSelect) return [album];
        const limit = Number(query.get('gallery_photos.limit') ?? linked.length);
        return [{ ...album, gallery_photos: linked.slice(0, limit) }];
      });
    }
    const range = request.headers().range?.split('-') ?? [];
    const start = Number(query.get('offset') ?? range[0] ?? 0);
    const limit = Number(query.get('limit') ?? (range[1] ? Number(range[1]) - start + 1 : 1000));
    const result = rows.slice(start, start + limit);
    const contentRange = result.length ? start + '-' + (start + result.length - 1) + '/' + rows.length : '*/' + rows.length;
    return json(single ? (result[0] ?? null) : result, 200, { 'content-range': contentRange });
  });
  if (role) {
    await context.addInitScript(user => {
      localStorage.setItem('sb-champions-auth-token', JSON.stringify({
        access_token: 'acceptance-access',
        refresh_token: 'acceptance-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        expires_in: 3600,
        token_type: 'bearer',
        user,
      }));
    }, user);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  return {
    context, page, data, requests, storagePaths, errors,
    allowAlbumReads: () => { blockAlbumReads = false; },
    allowVideoReads: () => { blockVideoReads = false; },
  };
}

let failures = 0;
let passed = 0;
async function check(name, options, run) {
  const filter = process.env.ACCEPTANCE_CASE_FILTER;
  if (filter && !name.includes(filter)) return;
  const harness = await fixture(options);
  try {
    await run(harness);
    assert.deepEqual(harness.errors, [], 'Errores no controlados en el navegador');
    console.log('PASS ' + name);
    passed++;
  } catch (error) {
    console.error('FAIL ' + name + ': ' + error.stack);
    failures++;
  } finally {
    await harness.context.close();
  }
}

async function openMedia(page) {
  await page.goto(new URL('media', base).href, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Medios y Multimedia', exact: true }).waitFor();
}

async function openAdminMedia(page) {
  await page.goto(new URL('admin', base).href, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Multimedia', exact: true }).click();
  await page.getByRole('tab', { name: 'Álbumes', exact: true }).waitFor();
}

async function assertPhotoPreview(image, originalSize) {
  await image.scrollIntoViewIfNeeded();
  const { width, height, objectFit, naturalWidth, naturalHeight } = await image.evaluate(async element => {
    await element.decode();
    const box = element.getBoundingClientRect();
    return {
      width: box.width,
      height: box.height,
      objectFit: getComputedStyle(element).objectFit,
      naturalWidth: element.naturalWidth,
      naturalHeight: element.naturalHeight,
    };
  });
  assert(width > 0 && Math.abs(height - width * 2 / 3) < 1, 'Vista previa visible en proporción 3:2');
  assert.equal(objectFit, 'contain', 'La foto se muestra completa');
  if (originalSize) assert.deepEqual([naturalWidth, naturalHeight], originalSize);
}

function albumPanel(page) {
  return page.getByRole('tabpanel', { name: /^(FEMENIL|JUVENIL|VARONIL)$/ });
}

try {
  for (const width of [1440, 390]) {
    await check(`Portada ${width}: prioridad nacional, enlaces directos y reproducción`, { width, data: homeSeed() }, async ({ page }) => {
      const spotRequests = [];
      page.on('request', request => {
        if (new URL(request.url()).pathname === '/ctt-promo-26.mp4') spotRequests.push(request.url());
      });
      await page.goto(base.href, { waitUntil: 'domcontentloaded' });
      const media = page.getByRole('region', { name: 'Galerías y videos', exact: true });
      const albums = media.locator('a[href^="/media?album="]');
      const videos = media.locator('a[href^="/media?tipo=video&pieza="]');
      await albums.first().waitFor();
      await videos.first().waitFor();
      assert.deepEqual(await albums.getByRole('heading').allTextContents(), ['Jornada 1 Juvenil', 'Jornada 1', 'Recepción de equipos']);
      assert.deepEqual(await videos.getByRole('heading').allTextContents(), ['Video nacional', 'Video reciente 3', 'Video reciente 2']);
      assert.equal(await page.getByRole('heading', { name: 'Spot Copa Telmex Telcel' }).count(), 0);
      assert.deepEqual(spotRequests, []);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const news = await page.getByRole('heading', { name: 'Lo Último del Torneo' }).boundingBox();
      const mediaBox = await media.boundingBox();
      const info = await page.locator('#informacion').boundingBox();
      assert(news.y < mediaBox.y && mediaBox.y + mediaBox.height <= info.y);
      const albumCard = media.getByRole('link', { name: /^Jornada 1 Galería · femenil$/i });
      const cover = albumCard.locator('img');
      await assertPhotoPreview(cover, [1200, 800]);
      const coverBox = await cover.boundingBox();
      const cardBox = await albumCard.boundingBox();
      assert(coverBox.width >= 300 && Math.abs(coverBox.width - cardBox.width) < 1, 'La portada ocupa todo el ancho de la tarjeta');
      const firstAlbum = await albums.first().boundingBox();
      const firstVideo = await videos.first().boundingBox();
      assert(width === 1440 ? Math.abs(firstAlbum.y - firstVideo.y) < 1 : firstVideo.y >= firstAlbum.y + firstAlbum.height);
      await assertPhotoPreview(videos.first().locator('img:not([aria-hidden])'), [800, 1200]);

      await albums.first().click();
      for (let attempt = 0; attempt < 2; attempt++) {
        await page.getByRole('heading', { name: 'Jornada 1 Juvenil', exact: true }).waitFor();
        await assertPhotoPreview(page.getByRole('img', { name: 'Partido Juvenil', exact: true }));
        assert.equal(await page.getByRole('tab', { name: 'JUVENIL' }).getAttribute('aria-selected'), 'true');
        if (attempt === 0) await page.reload({ waitUntil: 'domcontentloaded' });
      }
      await page.getByRole('button', { name: 'Volver a álbumes' }).click();
      await page.getByRole('button', { name: /Jornada 1 Juvenil/ }).waitFor();
      assert.equal(new URL(page.url()).search, '');

      await page.goto(base.href, { waitUntil: 'domcontentloaded' });
      await videos.first().click();
      const dialog = page.getByRole('dialog', { name: 'Video nacional' });
      const player = dialog.locator('video');
      await player.evaluate(element => {
        element.muted = true;
        return element.play();
      });
      await page.waitForFunction(() => document.querySelector('[role="dialog"] video')?.currentTime > 0);
      await dialog.getByRole('link', { name: 'Abrir video original' }).waitFor();
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });

      await page.goto(base.href, { waitUntil: 'domcontentloaded' });
      await media.getByRole('link', { name: 'Foto anterior a los álbumes' }).click();
      await page.getByRole('dialog', { name: 'Foto anterior a los álbumes' })
        .getByRole('img', { name: 'Foto anterior a los álbumes' }).waitFor();
    });
  }

  for (const failPublicAlbums of [true, false]) {
    await check(`Portada: conserva ${failPublicAlbums ? 'videos' : 'álbumes'} si falla el otro bloque`, {
      data: homeSeed(), failPublicAlbums, failVideoReads: !failPublicAlbums,
    }, async ({ page }) => {
      await page.goto(base.href, { waitUntil: 'domcontentloaded' });
      const media = page.getByRole('region', { name: 'Galerías y videos', exact: true });
      await media.getByRole('link', { name: failPublicAlbums ? 'Video nacional' : 'Jornada 1 Juvenil' }).waitFor();
      assert.equal(await media.locator(failPublicAlbums ? 'a[href^="/media?album="]' : 'a[href^="/media?tipo=video&pieza="]').count(), 0);
      assert.equal(await media.getByRole('link', { name: 'Ver toda la multimedia' }).getAttribute('href'), '/media');
    });
  }

  await check('Portada sin contenido; enlace a álbum eliminado permite volver al listado', {
    data: { albums: [], photos: [], videos: [] },
  }, async ({ page }) => {
    await page.goto(base.href, { waitUntil: 'domcontentloaded' });
    const media = page.getByRole('region', { name: 'Galerías y videos', exact: true });
    await media.getByRole('status').filter({ hasText: 'Aún no hay galerías ni videos disponibles.' }).waitFor();
    await media.getByRole('link', { name: 'Ver toda la multimedia' }).waitFor();
    await page.goto(new URL('media?album=22222222-2222-4222-8222-222222222222', base).href);
    await page.getByRole('status').filter({ hasText: 'Este álbum ya no está disponible.' }).waitFor();
    await page.getByRole('button', { name: 'Volver a álbumes' }).click();
    await page.getByRole('status').filter({ hasText: 'Aún no hay álbumes en FEMENIL.' }).waitFor();
  });

  await check('Escritorio: categorías, orden y fotos del álbum elegido', {}, async ({ page, requests }) => {
    await openMedia(page);
    const categoryTabs = page.getByRole('tablist', { name: 'Categorías de multimedia' });
    assert.deepEqual((await categoryTabs.getByRole('tab').allTextContents()).map(text => text.trim()), categories);
    assert.equal(await page.getByRole('tab', { name: 'FEMENIL' }).getAttribute('aria-selected'), 'true');
    await page.getByText('Jornada 1', { exact: true }).waitFor();
    await page.getByText('Recepción de equipos', { exact: true }).waitFor();
    const entries = albumPanel(page);
    assert.deepEqual(await entries.getByRole('heading').allTextContents(), ['Jornada 1', 'Recepción de equipos']);
    assert.match(await entries.innerText(), /28 de noviembre/i, 'La fecha corresponde al día guardado en México');
    assert.equal(await page.getByText('Álbum sin fotos', { exact: true }).count(), 0);
    assert.equal(await page.getByText('Jornada 1 Juvenil', { exact: true }).count(), 0);
    await assertPhotoPreview(page.getByRole('button', { name: /Jornada 1/ }).locator('img'), [1200, 800]);
    await assertPhotoPreview(page.getByRole('button', { name: /Recepción de equipos/ }).locator('img'), [800, 1200]);
    await page.getByText('Jornada 1', { exact: true }).click();
    const image = page.getByRole('img', { name: 'Partido inaugural', exact: true });
    await assertPhotoPreview(image, [1200, 800]);
    assert.equal(await page.getByRole('img', { name: 'Llegada de equipos', exact: true }).count(), 0);
    await page.getByRole('button', { name: /Volver a álbumes/i }).click();
    await page.getByText('Jornada 1', { exact: true }).waitFor();
    await page.getByRole('tab', { name: 'JUVENIL', exact: true }).click();
    await page.getByText('Jornada 1 Juvenil', { exact: true }).waitFor();
    assert.equal(await page.getByText('Recepción de equipos', { exact: true }).count(), 0);
    assert(requests.some(request => request.table === 'media_albums' && request.query.category === 'eq.femenil' && /album_date\.desc/.test(request.query.order)));
    assert(requests.some(request => request.table === 'media_albums' && request.query.category === 'eq.juvenil'));
    assert(requests.some(request => request.table === 'gallery_photos' && request.query.album_id === 'eq.f-jornada'));
    assert(!requests.some(request => ['featured_videos', 'live_streams'].includes(request.table)));
  });

  await check('Móvil: tres categorías y estado vacío sin desbordamiento', { width: 390 }, async ({ page }) => {
    await openMedia(page);
    const album = page.getByRole('button', { name: /Jornada 1/ });
    await assertPhotoPreview(album.locator('img'), [1200, 800]);
    await album.click();
    await assertPhotoPreview(page.getByRole('img', { name: 'Partido inaugural' }), [1200, 800]);
    for (const name of categories) {
      const box = await page.getByRole('tab', { name, exact: true }).boundingBox();
      assert(box && box.x >= 0 && box.x + box.width <= 390.5, name + ' visible en pantalla');
    }
    await page.getByRole('tab', { name: 'VARONIL', exact: true }).click();
    await page.getByText(/no hay álbumes|aún no hay álbumes/i).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  });

  await check('Álbum grande: segunda página conserva las fotos de la primera', { data: seed({ longAlbum: true }) }, async ({ page, requests }) => {
    await openMedia(page);
    await page.getByText('Jornada 1', { exact: true }).click();
    const photos = albumPanel(page).getByRole('img');
    await photos.first().waitFor();
    const initialCount = await photos.count();
    assert(initialCount > 0 && initialCount < 141);
    await page.getByRole('button', { name: /cargar más|ver más|mostrar más/i }).click();
    await page.waitForFunction(count => [...document.querySelectorAll('[role=tabpanel]')].some(
      panel => panel.querySelectorAll('img').length > count
    ), initialCount);
    assert.equal(await page.getByRole('img', { name: 'Partido inaugural', exact: true }).count(), 1);
    assert(requests.filter(request => request.table === 'gallery_photos' && request.query.album_id === 'eq.f-jornada').length >= 2);
  });

  await check('Fallo de lectura: aviso y reintento desde la página', { failPublicAlbums: true }, async ({ page, allowAlbumReads }) => {
    await openMedia(page);
    await page.getByRole('alert').filter({ hasText: 'No se pudieron cargar los álbumes.' }).waitFor();
    assert.equal(await page.getByText('Jornada 1', { exact: true }).count(), 0);
    assert.equal(await page.getByRole('tablist', { name: 'Categorías de multimedia' }).getByRole('tab').count(), 3);
    allowAlbumReads();
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await page.getByText('Jornada 1', { exact: true }).waitFor();
  });

  const videoData = seed();
  const sources = [
    ['Archivo de video', mockApi + '/fixture-file.mp4'],
    ['YouTube corto', 'https://youtube.com/shorts/dQw4w9WgXcQ'],
    ['Vimeo', 'https://vimeo.com/123456789'],
    ['Enlace externo', 'https://example.test/ver?video=1'],
    ['URL inválida', 'javascript:void(0)'],
    ...Array.from({ length: 10 }, (_, index) => ['Video ' + index, 'https://example.test/video-' + index + '.mp4']),
  ];
  videoData.videos = sources.map(([title, video_url], index) => ({
    id: String(index),
    title,
    video_url,
    created_at: new Date(Date.UTC(2026, 11, 1, 0, 0, 59 - index)).toISOString(),
  })).reverse();
  await check('Videos: reproducción, enlaces y paginación con álbumes intactos', { data: videoData }, async ({ page, requests }) => {
    await openMedia(page);
    await page.getByRole('tab', { name: 'JUVENIL', exact: true }).click();
    await page.getByRole('button', { name: /Jornada 1 Juvenil/ }).click();
    const photo = page.getByRole('img', { name: 'Partido Juvenil', exact: true });
    await assertPhotoPreview(photo);
    assert(!requests.some(request => request.table === 'featured_videos'), 'Videos se consulta al abrir la pestaña');
    await page.getByRole('tab', { name: 'Videos', exact: true }).click();
    const videos = page.getByRole('tabpanel', { name: 'Videos', exact: true });
    const headings = videos.getByRole('heading');
    await headings.first().waitFor();
    assert.deepEqual(await headings.allTextContents(), sources.slice(0, 12).map(([title]) => title));
    assert.equal(await videos.locator('iframe, video').count(), 0);
    await videos.getByRole('button', { name: 'Ver más videos' }).click();
    await videos.getByRole('heading', { name: 'Video 9', exact: true }).waitFor();
    assert.deepEqual(await headings.allTextContents(), sources.map(([title]) => title));

    const card = (title) => videos.getByRole('heading', { name: title, exact: true }).locator('../..');
    const native = card('Archivo de video');
    await Promise.all([
      page.waitForRequest(request => request.url() === mockApi + '/fixture-file.mp4'),
      native.getByRole('button', { name: 'Ver aquí', exact: true }).click(),
    ]);
    await native.getByRole('status').filter({ hasText: 'No se pudo cargar el reproductor.' }).waitFor();
    assert.equal(await native.getByRole('link', { name: 'Abrir video original' }).getAttribute('href'), sources[0][1]);

    await card('YouTube corto').getByRole('button', { name: 'Ver aquí', exact: true }).click();
    assert.equal(await videos.locator('iframe').getAttribute('src'), 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0');
    await page.setViewportSize({ width: 390, height: 900 });
    await card('Vimeo').getByRole('button', { name: 'Ver aquí', exact: true }).click();
    assert.equal(await videos.locator('iframe').getAttribute('src'), 'https://player.vimeo.com/video/123456789');
    assert.equal(await card('Enlace externo').getByRole('button').count(), 0);
    assert.equal(await card('Enlace externo').getByRole('link').getAttribute('href'), sources[3][1]);
    assert.equal(await card('URL inválida').getByRole('link').count(), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('tab', { name: 'Álbumes', exact: true }).click();
    assert.equal(await page.getByRole('tab', { name: 'JUVENIL' }).getAttribute('aria-selected'), 'true');
    await assertPhotoPreview(photo);
    assert.equal(await page.locator('iframe[title="Vimeo"]').count(), 0);
  });

  await check('Videos: error, reintento y lista vacía', {
    data: { ...seed(), videos: [] },
    failVideoReads: true,
  }, async ({ page, allowVideoReads }) => {
    await openMedia(page);
    await page.getByRole('tab', { name: 'Videos', exact: true }).click();
    const videos = page.getByRole('tabpanel', { name: 'Videos', exact: true });
    await videos.getByRole('status').filter({ hasText: 'Cargando videos…' }).waitFor();
    await videos.getByRole('alert').filter({ hasText: 'No se pudieron cargar los videos.' }).waitFor();
    allowVideoReads();
    await videos.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await videos.getByRole('status').filter({ hasText: 'Aún no hay videos disponibles.' }).waitFor();
  });

  await check('Administrador: proporción de las fotos y vista previa del formulario', { role: 'admin' }, async ({ page, requests }) => {
    await openAdminMedia(page);
    await page.getByRole('combobox', { name: 'Álbum', exact: true }).click();
    await page.getByRole('option', { name: /FEMENIL · Jornada 1/ }).click();
    await assertPhotoPreview(page.getByRole('img', { name: 'Partido inaugural' }), [1200, 800]);
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const preview = dialog.getByRole('img', { name: 'Vista previa' });
    await assertPhotoPreview(preview, [1200, 800]);
    await page.setViewportSize({ width: 390, height: 650 });
    await assertPhotoPreview(preview, [1200, 800]);
    await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    const galleryWrites = requests.filter(request =>
      ['gallery_photos', 'media_albums', 'storage'].includes(request.table) && request.method !== 'GET'
    );
    assert.deepEqual(galleryWrites, [], 'Previsualizar y cancelar no guarda cambios en la galería');
  });

  await check('Administrador: alta, reintento del lote y medios existentes', { role: 'admin', failPhotoResponse: true }, async ({ page, data, requests, storagePaths }) => {
    await openAdminMedia(page);
    await page.getByRole('button', { name: 'Crear álbum', exact: true }).click();
    const create = page.getByRole('dialog');
    const category = create.getByRole('combobox', { name: 'Categoría', exact: true });
    await category.click();
    assert.deepEqual((await page.getByRole('option').allTextContents()).map(text => text.trim()), categories);
    await page.getByRole('option', { name: 'VARONIL', exact: true }).click();
    await create.getByLabel('Nombre del álbum', { exact: true }).fill('Jornada 2');
    await create.getByLabel('Fecha', { exact: true }).fill('2026-11-29');
    await create.getByRole('button', { name: 'Crear álbum', exact: true }).click();
    await create.waitFor({ state: 'hidden' });

    const album = data.albums.find(album => album.title === 'Jornada 2');
    assert(album && uuid.test(album.id));
    assert.equal(album.category, 'varonil');
    assert.equal(album.album_date, '2026-11-29');
    assert(requests.some(request => request.table === 'media_albums' && request.method === 'POST' && request.prefer.includes('resolution=ignore-duplicates')));

    const publicReader = await fixture({ data, width: 390 });
    try {
      await openMedia(publicReader.page);
      await publicReader.page.getByRole('tab', { name: 'VARONIL', exact: true }).click();
      await publicReader.page.getByText(/no hay álbumes|aún no hay álbumes/i).waitFor();
      assert.equal(await publicReader.page.getByText('Jornada 2', { exact: true }).count(), 0);

      await page.getByRole('button', { name: 'Subir varias fotos', exact: true }).click();
      const bulk = page.getByRole('dialog');
      await bulk.locator('input[type=file]').setInputFiles([
        { name: 'Primera.png', mimeType: 'image/png', buffer: photoFile },
        { name: 'Reintento.png', mimeType: 'image/png', buffer: photoFile },
      ]);
      await assertPhotoPreview(bulk.getByRole('img', { name: 'Primera', exact: true }));
      await assertPhotoPreview(bulk.getByRole('img', { name: 'Reintento', exact: true }));
      const submit = bulk.getByRole('button', { name: 'Subir lote', exact: true });
      await submit.click();
      await bulk.getByText('No se pudo guardar esta foto.', { exact: true }).waitFor();
      assert.equal(await bulk.getByText('Subida', { exact: true }).count(), 1);
      assert(await bulk.getByLabel('Título', { exact: true }).nth(1).isDisabled(), 'Un reintento conserva los datos del primer intento');
      await bulk.getByRole('button', { name: /subir lote|reintentar/i }).click();
      await bulk.waitFor({ state: 'hidden' });

      const writes = requests.filter(request => request.table === 'gallery_photos' && request.method === 'POST');
      assert.equal(writes.length, 3, 'Una escritura exitosa y dos intentos de la foto pendiente');
      assert(writes.every(request => request.body.album_id === album.id && uuid.test(request.body.id)));
      assert(writes.every(request => request.prefer.includes('resolution=ignore-duplicates')));
      const retries = writes.filter(request => request.body.title === 'Reintento');
      assert.equal(retries.length, 2);
      assert.equal(retries[0].body.id, retries[1].body.id);
      assert.equal(retries[0].body.image_url, retries[1].body.image_url);
      assert.equal(storagePaths.size, 2);
      assert.deepEqual(data.photos.filter(photo => photo.album_id === album.id).map(photo => photo.title), ['Primera', 'Reintento']);

      await publicReader.page.reload({ waitUntil: 'domcontentloaded' });
      await publicReader.page.getByRole('tab', { name: 'VARONIL', exact: true }).click();
      await publicReader.page.getByText('Jornada 2', { exact: true }).click();
      await publicReader.page.getByRole('img', { name: 'Primera', exact: true }).waitFor();
      await publicReader.page.getByRole('img', { name: 'Reintento', exact: true }).waitFor();
      assert.deepEqual(publicReader.errors, []);
    } finally {
      await publicReader.context.close();
    }

    await page.getByRole('tab', { name: 'Videos', exact: true }).click();
    await page.getByText('Video existente', { exact: true }).waitFor();
    await page.getByRole('tab', { name: 'Transmisiones', exact: true }).click();
    await page.getByText('Transmisión existente', { exact: true }).waitFor();
  });

  await check('Moderador: lectura de álbumes sin controles de escritura', { role: 'moderator' }, async ({ page, requests }) => {
    await openAdminMedia(page);
    const album = page.getByRole('combobox', { name: 'Álbum', exact: true });
    await album.click();
    await page.getByRole('option', { name: /FEMENIL · Jornada 1/ }).waitFor();
    assert.equal(await page.getByRole('option', { name: /Álbum sin fotos/ }).count(), 0);
    await page.keyboard.press('Escape');
    for (const name of ['Crear álbum', 'Subir varias fotos', 'Agregar foto', 'Editar', 'Eliminar']) {
      assert.equal(await page.getByRole('button', { name, exact: true }).count(), 0);
    }
    assert(!requests.some(request => request.table === 'media_albums' && request.method !== 'GET'));
  });

  await check('Visitante: administración requiere sesión', {}, async ({ page, requests }) => {
    await page.goto(new URL('admin', base).href, { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/auth');
    assert(!requests.some(request => request.table === 'media_albums' && request.method !== 'GET'));
  });
} finally {
  await browser.close();
}

console.log(passed + ' aprobadas, ' + failures + ' fallidas');
assert(passed + failures > 0, 'No se ejecutó ningún caso');
if (failures) process.exitCode = 1;
