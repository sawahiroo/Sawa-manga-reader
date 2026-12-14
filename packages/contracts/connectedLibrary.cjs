const PROVIDER_OPERATIONS = Object.freeze(['search', 'catalogue', 'read', 'download', 'checkUpdates', 'tracking']);

function describeProvider(id, operations, authentication = 'none') {
  if (!id || !Array.isArray(operations) || operations.some(operation => !PROVIDER_OPERATIONS.includes(operation))) {
    throw new TypeError('Capacités du fournisseur invalides.');
  }
  return { id, authentication, capabilities: Object.fromEntries(PROVIDER_OPERATIONS.map(operation => [operation, operations.includes(operation)])) };
}

module.exports = { PROVIDER_OPERATIONS, describeProvider };
