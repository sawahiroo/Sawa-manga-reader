const archiveTypes = new Set(['cbz', 'zip', 'rar', '7z', 'epub']);

const archiveErrors = {
  ARCHIVE_LIMIT: 'Cette archive dépasse les limites de lecture de Sawa.',
  ARCHIVE_UNSUPPORTED: 'Cette archive est chiffrée ou utilise un mode de compression non pris en charge.',
  ARCHIVE_CORRUPT: 'Cette archive est illisible ou endommagée.',
  ARCHIVE_IO: 'Impossible d’accéder à cette archive.',
  ARCHIVE_EMPTY: 'Cette archive ne contient aucune page image lisible.',
  ARCHIVE_EPUB_REFLOWABLE: 'Ce livre EPUB utilise une mise en page ajustable. Sawa lit les EPUB à mise en page fixe.',
  ARCHIVE_BUSY: 'Le lecteur traite déjà trop de demandes. Rouvrez ce chapitre pour réessayer.',
  ARCHIVE_TIMEOUT: 'Le chargement de cette archive a pris trop de temps.',
  NATIVE_UNAVAILABLE: 'Le module de lecture RAR et 7z est indisponible dans cette version de Sawa.'
};

export function isArchiveChapter(chapter) {
  return archiveTypes.has(chapter?.containerType) || /\.(cbz|zip|cbr|rar|cb7|7z|epub)$/i.test(chapter?.path || '');
}

export function describeArchiveError(error) {
  const code = error?.message?.match(/\b(?:ARCHIVE_[A-Z_]+|NATIVE_UNAVAILABLE)\b/)?.[0];
  return archiveErrors[code] || 'Impossible de traiter cette archive.';
}
