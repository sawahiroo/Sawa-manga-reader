import fs from 'node:fs/promises';
import http from 'node:http';
import { once } from 'node:events';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import yazl from 'yazl';
import { createIsolatedProfile, fixtureLibraryRoot, launchSawa, removeIsolatedProfile } from './electronFixture.js';

async function serveCatalogue(profile) {
  const firstChapter = path.join(fixtureLibraryRoot(profile), 'Etoile du Matin', 'Chapitre 01');
  const first = await fs.readFile(path.join(firstChapter, '001.png'));
  const second = await fs.readFile(path.join(firstChapter, '002.png'));
  const zip = new yazl.ZipFile();
  zip.addBuffer(first, '1.png');
  zip.addBuffer(second, '2.png');
  zip.end();
  const chunks = [];
  for await (const chunk of zip.outputStream) chunks.push(chunk);
  const archive = Buffer.concat(chunks);
  let outage = false;
  const server = http.createServer((request, response) => {
    const send = (type, body) => response.writeHead(200, { 'Content-Type': type }).end(body);
    if (outage) { response.writeHead(503).end(); return; }
    if (request.url === '/catalogue') {
      send('application/atom+xml;profile=opds-catalog', `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:pse="http://vaemendis.net/opds-pse/ns">
        <entry><id>urn:demo:archive</id><title>Édition à télécharger</title><link href="/édition.cbz" type="application/vnd.comicbook+zip" rel="http://opds-spec.org/acquisition"/></entry>
        <entry><id>urn:demo:stream</id><title>Lecture en flux</title><link href="/stream/{pageNumber}" type="image/png" rel="http://vaemendis.net/opds-pse/stream" pse:count="2"/></entry>
      </feed>`);
    } else if (request.url === '/%C3%A9dition.cbz') {
      send('application/vnd.comicbook+zip', archive);
    } else if (request.url === '/stream/0' || request.url === '/stream/1') {
      send('image/png', request.url.endsWith('/0') ? first : second);
    } else response.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    archive,
    endpoint: `http://127.0.0.1:${server.address().port}/catalogue`,
    setOutage: value => { outage = value; },
    close: () => { server.close(); server.closeAllConnections(); }
  };
}

for (const mode of ['horizon', 'classic', 'kavita']) {
  test(`ouvre la bibliothèque distante et lit un flux OPDS dans ${mode}`, async () => {
    const profile = createIsolatedProfile({ interfaceMode: mode, mangaCount: 6, vaultMangaCount: 1 });
    const catalogue = await serveCatalogue(profile);
    let running;
    try {
      running = await launchSawa(profile);
      const { page, application } = running;
      const status = () => page.evaluate(() => window.mangaAPI.getConnectedLibrary());
      expect(await status()).toMatchObject({ ok: false });
      await page.getByText('Sources', { exact: true }).first().click();
      const remote = page.getByRole('group', { name: 'Bibliothèque connectée' });
      await expect(remote).toBeVisible();
      const feedback = page.locator('.connected-library > [role="status"]');
      await page.getByText('Ajouter une bibliothèque distante', { exact: true }).click();
      await page.getByLabel('Nom', { exact: true }).fill('Catalogue E2E');
      await page.getByLabel('Adresse du catalogue ou dossier').fill(catalogue.endpoint);
      await page.getByLabel('Autoriser HTTP sur le réseau local').check();
      await page.getByRole('button', { name: 'Enregistrer la connexion' }).click();
      const remotes = page.getByRole('listitem').filter({ hasText: 'Catalogue E2E' });
      await remotes.getByRole('button', { name: 'Parcourir' }).click();
      const projection = await status();
      expect(projection.data.works.some(work => work.title === 'Secret du Coffre')).toBe(false);
      expect(JSON.stringify(projection)).not.toContain(catalogue.endpoint);

      const stream = page.getByRole('listitem').filter({ hasText: 'Lecture en flux' });
      await expect(stream.getByRole('button', { name: 'Télécharger' })).toHaveCount(0);
      await stream.getByRole('button', { name: 'Lire', exact: true }).click();
      const reader = page.getByRole('region', { name: 'Lecture distante' });
      await expect.poll(() => reader.getByRole('img', { name: 'Page 1' }).evaluate(img => img.naturalWidth)).toBe(48);
      await reader.getByRole('button', { name: 'Page suivante' }).click();
      await expect.poll(() => reader.getByRole('img', { name: 'Page 2' }).evaluate(img => img.naturalWidth)).toBe(48);
      await reader.getByRole('button', { name: 'Fermer la lecture' }).click();
      await expect(reader).toHaveCount(0);

      if (mode === 'horizon') {
        const download = path.join(profile, 'téléchargement.cbz');
        await application.evaluate(({ dialog }, filePath) => {
          dialog.showSaveDialog = async () => ({ canceled: false, filePath });
        }, download);
        const edition = page.getByRole('listitem').filter({ hasText: 'Édition à télécharger' });
        await edition.getByRole('button', { name: 'Lire', exact: true }).click();
        await expect.poll(() => reader.getByRole('img', { name: 'Page 1' }).evaluate(img => img.naturalWidth)).toBe(48);
        await reader.getByRole('button', { name: 'Fermer la lecture' }).click();
        await edition.getByRole('button', { name: 'Télécharger' }).click();
        await expect(feedback).toContainText('Fichier enregistré');
        expect(await fs.readFile(download)).toEqual(catalogue.archive);
        await edition.getByRole('button', { name: 'Télécharger' }).click();
        await expect(page.getByRole('alert')).toContainText('existe déjà');
        expect(await fs.readFile(download)).toEqual(catalogue.archive);
        catalogue.setOutage(true);
        await remotes.getByRole('button', { name: 'Parcourir' }).click();
        await expect(page.getByText('Catalogue en cache.', { exact: false })).toBeVisible();
        catalogue.setOutage(false);
        await remotes.getByRole('button', { name: 'Parcourir' }).click();
        await expect(page.getByText('Catalogue en cache.', { exact: false })).toHaveCount(0);
      }

      await remote.getByRole('button', { name: 'Suivi de lecture' }).click();
      await expect(page.getByRole('heading', { name: 'Connexion OAuth' })).toBeVisible();
      await remote.getByRole('button', { name: 'Mises à jour' }).click();
      await expect(page.getByRole('button', { name: 'Vérifier maintenant' })).toBeDisabled();
      await page.getByLabel('Vérifications automatiques').check();
      await page.getByLabel('Intervalle en minutes').fill('75');
      await page.getByRole('button', { name: 'Enregistrer les préférences' }).click();
      await expect(feedback).toContainText('Préférences enregistrées');
      const saved = await page.evaluate(() => window.mangaAPI.getSourceUpdates());
      expect(saved.data.preferences).toMatchObject({ enabled: true, intervalMinutes: 75 });
      await remote.getByRole('button', { name: 'Bibliothèques distantes' }).click();
      await remotes.getByRole('button', { name: 'Déconnecter' }).click();
      await expect(page.getByText('Aucune bibliothèque distante pour ce profil.')).toBeVisible();
    } finally {
      await running?.application.close();
      catalogue.close();
      await removeIsolatedProfile(profile);
    }
  });
}

test('réserve la bibliothèque connectée aux onglets publics', async () => {
  const profile = createIsolatedProfile({ interfaceMode: 'classic', mangaCount: 6, incognito: true });
  let running;
  try {
    running = await launchSawa(profile);
    await running.page.getByText('Sources', { exact: true }).first().click();
    await expect(running.page.getByText('Ouvre un onglet public pour accéder à la bibliothèque connectée.')).toBeVisible();
    expect(await running.page.evaluate(() => window.mangaAPI.getConnectedLibrary())).toMatchObject({ ok: false });
  } finally {
    await running?.application.close();
    await removeIsolatedProfile(profile);
  }
});
