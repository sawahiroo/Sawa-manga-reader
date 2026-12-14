const DIRECTORY = '.sawa-organisateur';

function isOrganizerDirectory(name) {
  return String(name).toLowerCase() === DIRECTORY;
}

module.exports = { DIRECTORY, isOrganizerDirectory };
