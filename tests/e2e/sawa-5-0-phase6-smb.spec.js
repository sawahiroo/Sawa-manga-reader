import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, fixtureLibraryRoot, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

test('préserve une bibliothèque SMB montée lors du démontage et retrouve les pages après remontage', async () => {
  const backing = process.env.SAWA_PHASE6_SMB_FIXTURE_DIR;
  test.skip(process.platform !== 'linux' || !backing, 'Nécessite le serveur Samba de test en boucle locale et les droits de montage.');
  const profile = createIsolatedProfile({ interfaceMode: 'classic', mangaCount: 6, vaultMangaCount: 0 });
  const sharedName = path.basename(profile);
  const shareCopy = path.join(backing, sharedName);
  const mountPath = path.join(profile, 'bibliothèque-smb');
  const libraryPath = path.join(mountPath, sharedName);
  let running;
  let mounted = false;
  async function mount() {
    await fs.mkdir(mountPath);
    execFileSync('mount', ['-t', 'cifs', '//127.0.0.1/sawa-fixture', mountPath, '-o', 'ro,guest,vers=3.0']);
    mounted = true;
  }
  async function unmount() {
    execFileSync('umount', [mountPath]);
    mounted = false;
    await fs.rmdir(mountPath);
  }
  const bootstrap = () => running.page.evaluate(() => window.mangaAPI.bootstrap());
  const pages = chapterPath => running.page.evaluate(target => window.mangaAPI.getChapterPages(target, { requestId: crypto.randomUUID() }), chapterPath);
  const rescan = () => running.page.evaluate(() => window.mangaAPI.forceRescan());
  async function close() {
    await running.application.close();
    running = null;
  }
  try {
    await fs.cp(fixtureLibraryRoot(profile), shareCopy, { recursive: true, errorOnExist: true, force: false });
    const seed = readFixtureState(profile);
    seed.categories[0].path = libraryPath;
    await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(seed));
    await mount();
    running = await launchSawa(profile);
    const first = await bootstrap();
    const manga = first.library.allMangas.find(item => item.path === path.join(libraryPath, 'Etoile du Matin'));
    const chapter = manga.chapters[0];
    expect(chapter.path).toContain(libraryPath);
    expect((await fs.readdir(chapter.path)).filter(name => name.endsWith('.png'))).toHaveLength(4);
    expect(await pages(chapter.path)).toHaveLength(4);
    await running.page.evaluate(id => window.mangaAPI.toggleFavoriteLight(id), manga.id);
    await close();

    await unmount();
    running = await launchSawa(profile);
    expect(await rescan()).toMatchObject({ ok: true });
    const offline = await bootstrap();
    expect(offline.library.categories[0]).toMatchObject({ availability: 'missing' });
    expect(offline.library.allMangas.find(item => item.id === manga.id)).toMatchObject({ readOnly: true, isFavorite: true });
    expect(await pages(chapter.path)).toHaveLength(0);
    await close();

    await mount();
    running = await launchSawa(profile);
    expect(await rescan()).toMatchObject({ ok: true });
    const restored = await bootstrap();
    expect(restored.library.categories[0]).toMatchObject({ availability: 'available' });
    expect(restored.library.allMangas.find(item => item.id === manga.id)).toMatchObject({ isFavorite: true });
    expect(await pages(chapter.path)).toHaveLength(4);
  } finally {
    await running?.application.close();
    if (mounted) await unmount();
    await removeIsolatedProfile(profile);
  }
});
