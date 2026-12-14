import { describe, expect, it, vi } from 'vitest';
import connectedAccess from '../packages/domain/connectedAccess.cjs';
import contracts from '../packages/contracts/connectedLibrary.cjs';
import connectorSecrets from '../electron/services/connectorSecrets.cjs';
import connectedLibrary from '../electron/services/connectedLibrary.cjs';

const { createConnectedAccess } = connectedAccess;
const { createConnectorSecrets } = connectorSecrets;

describe('périmètre des services connectés', () => {
  it.each(['déconnecté', 'remplacé'])('ignore le retour OAuth tardif d’un compte %s', async (action) => {
    let state = {};
    const enteredProtection = Promise.withResolvers();
    const releaseProtection = Promise.withResolvers();
    const currentCallback = { providerId: 'anilist', callbackUrl: 'https://oauth-fixture.invalid/retour' };
    const completeOAuth = vi.fn(async ({ config }) => ({ accessToken: `token-fixture-${config.clientId}` }));
    const service = connectedLibrary.createConnectedLibrary({
      profileId: 'main', platform: 'win32',
      repository: { readConnected: () => structuredClone(state), writeConnected: next => { state = next; } },
      safeStorage: {
        async isAsyncEncryptionAvailable() { return true; },
        async encryptStringAsync(payload) {
          if (JSON.parse(payload).config.clientId === 'premier') {
            enteredProtection.resolve();
            await releaseProtection.promise;
          }
          return Buffer.from('protection-fixture');
        }
      },
      listWorks: () => [], mayOperate: () => true, mayReadRemote: () => true,
      openExternal: async () => {},
      createTrackingProvider: () => ({
        beginOAuth: config => ({ config, authorizationUrl: 'https://anilist.co/api/v2/oauth/authorize' }),
        completeOAuth,
        getAccount: async token => ({ id: token.endsWith('premier') ? '7' : '8', name: 'Compte de test' })
      })
    });
    const start = clientId => service.beginTracking({ providerId: 'anilist', clientId, redirectUri: currentCallback.callbackUrl });
    await start('premier');
    const completion = service.finishTracking(currentCallback);
    const rejectedCompletion = expect(completion).rejects.toThrow('La connexion de suivi a changé.');
    await enteredProtection.promise;
    await expect(service.finishTracking(currentCallback)).rejects.toThrow('déjà en cours');
    expect(completeOAuth).toHaveBeenCalledTimes(1);

    if (action === 'remplacé') await start('second');
    else service.disconnectTracking('anilist');
    releaseProtection.resolve();
    await rejectedCompletion;
    expect((await service.status()).accounts).toEqual([]);
    expect(state.secrets?.['account:anilist']).toBeUndefined();

    if (action === 'remplacé') {
      expect((await service.finishTracking(currentCallback)).accounts).toEqual([
        { id: '8', name: 'Compte de test', providerId: 'anilist' }
      ]);
      expect(JSON.stringify(state)).not.toContain('token-fixture');
      expect(completeOAuth).toHaveBeenCalledTimes(2);
    }
    await expect(service.finishTracking(currentCallback)).rejects.toThrow('Démarre la connexion');
  });

  it('bloque un envoi enregistré pour une association remplacée', async () => {
    let state = {
      accounts: { anilist: { id: '7', providerId: 'anilist' } },
      links: { 'work:anilist:7': { mangaId: 'work', providerId: 'anilist', accountId: '7', remoteId: '9' } },
      jobs: [{ id: 'pending', mangaId: 'work', providerId: 'anilist', accountId: '7', remoteId: '8', status: 'queued' }]
    };
    const service = connectedLibrary.createConnectedLibrary({
      profileId: 'main', repository: { readConnected: () => structuredClone(state), writeConnected: next => { state = next; } },
      listWorks: () => [{ id: 'work' }], mayOperate: () => true,
      createTrackingProvider: () => { throw new Error('Cet envoi ne doit joindre aucun fournisseur.'); }
    });
    expect((await service.processJobs()).jobs[0]).toMatchObject({ status: 'blocked', remoteId: '8', error: 'L’association de suivi a changé.' });
    expect(state.links['work:anilist:7'].remoteId).toBe('9');
  });

  it('déclare les opérations et résout les identifiants stables dans le périmètre du profil', () => {
    expect(contracts.describeProvider('test', ['search', 'read'], 'oauth')).toMatchObject({
      capabilities: { search: true, read: true, download: false, tracking: false }, authentication: 'oauth'
    });
    expect(() => contracts.describeProvider('test', ['install'], 'oauth')).toThrow();
    const publicChapter = { id: 'public-c', locationId: 'chapter-stable', name: 'Chapitre 1', path: '/local/chapter' };
    const deniedChapter = { id: 'locked-c', name: 'Édition indisponible', path: '/local/locked' };
    const library = { allMangas: [
      { id: 'public', locationId: 'work-stable', displayTitle: 'Série publique', chapters: [publicChapter, deniedChapter] },
      { id: 'private', chapters: [{ id: 'private-c' }] },
      { id: 'hidden', categoryId: 'hidden-category', chapters: [] }
    ] };
    const service = createConnectedAccess({
      getLibrary: () => library,
      getPrivateIds: id => new Set(id === 'owner' ? ['private'] : ['private', 'public']),
      getHiddenCategories: () => new Set(['hidden-category']),
      canOpen: (id, chapter) => id === 'owner' && chapter === publicChapter
    });
    const owner = { profileId: 'owner' };
    expect(service.publicWorks(owner).map(work => work.id)).toEqual(['public']);
    expect(service.summary(owner, 'public')).toEqual({
      version: 1, id: 'work-stable', title: 'Série publique', chapters: [{ id: 'chapter-stable', title: 'Chapitre 1' }]
    });
    expect(service.chapter(owner, { workId: 'work-stable', chapterId: 'chapter-stable' })).toEqual(publicChapter);
    expect(service.chapter(owner, { workId: 'private', chapterId: 'private-c' })).toBe(null);
    expect(service.chapter(owner, { workId: 'public', chapterId: 'locked-c' })).toBe(null);
    expect(service.summary({ profileId: 'guest' }, 'public')).toBe(null);
    expect(service.publicWorks({ ...owner, incognito: true })).toEqual([]);
  });

  it('réécrit le secret et les métadonnées ensemble et n’enregistre rien en clair si le coffre système est indisponible', async () => {
    const state = { secrets: {} };
    const storeOptions = { readState: () => state, updateState: mutate => { mutate(state); } };
    const fixtures = new Map();
    const safeStorage = {
      async isAsyncEncryptionAvailable() { return true; },
      async encryptStringAsync(value) { fixtures.set('ciphertext-fixture', value); return Buffer.from('ciphertext-fixture'); },
      async decryptStringAsync(bytes) { return { result: fixtures.get(bytes.toString()) }; }
    };
    const store = createConnectorSecrets({ ...storeOptions, safeStorage, platform: 'win32' });
    const value = { token: 'personal-fixture' };
    store.store('account', await store.protect(value), draft => { draft.accountId = 123; });
    expect(state.accountId).toBe(123);
    expect(JSON.stringify(state)).not.toContain(value.token);
    expect(await createConnectorSecrets({ ...storeOptions, safeStorage, platform: 'win32' }).get('account')).toEqual(value);
    const fallback = createConnectorSecrets({
      ...storeOptions, safeStorage: { ...safeStorage, getSelectedStorageBackend: () => 'basic_text' }, platform: 'linux'
    });
    expect(await fallback.available()).toBe(false);
    const temporary = { token: 'temporary-fixture' };
    fallback.store('account', await fallback.protect(temporary));
    expect(state.secrets).toEqual({});
    expect(JSON.stringify(state)).not.toContain(temporary.token);
    expect(await fallback.get('account')).toEqual(temporary);
    fallback.clearMemory();
    expect(await fallback.get('account')).toBe(null);
  });
});
