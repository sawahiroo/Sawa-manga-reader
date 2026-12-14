function createConnectorSecrets({ safeStorage, platform, readState, updateState }) {
  const memory = new Map();
  async function available() {
    try {
      if (platform === 'linux' && !['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6'].includes(safeStorage.getSelectedStorageBackend())) return false;
      return await safeStorage.isAsyncEncryptionAvailable();
    } catch { return false; }
  }

  function forget(key, mutate = () => {}) {
    updateState(state => { delete state.secrets[key]; mutate(state); });
    memory.delete(key);
  }

  async function protect(value) {
    if (!await available()) return { value };
    try { return { encrypted: (await safeStorage.encryptStringAsync(JSON.stringify(value))).toString('base64') }; }
    catch { return { value }; }
  }

  function store(key, prepared, mutate = () => {}) {
    if (prepared.encrypted) {
      updateState(state => { state.secrets[key] = prepared.encrypted; mutate(state); });
      memory.delete(key);
    } else {
      forget(key, mutate);
      memory.set(key, prepared.value);
    }
  }

  async function get(key) {
    if (memory.has(key)) return memory.get(key);
    const encrypted = readState().secrets[key];
    if (!encrypted || !await available()) return null;
    try {
      const { result } = await safeStorage.decryptStringAsync(Buffer.from(encrypted, 'base64'));
      return typeof result === 'string' ? JSON.parse(result) : null;
    } catch { return null; }
  }

  return { available, protect, store, forget, get, clearMemory: () => memory.clear() };
}

module.exports = { createConnectorSecrets };
