const path = require('node:path');

const formats = new Map([
  ['.cbz', 'zip'], ['.zip', 'zip'],
  ['.cbr', 'rar'], ['.rar', 'rar'],
  ['.cb7', '7z'], ['.7z', '7z'], ['.epub', 'epub']
]);

function archiveFormat(fileName) {
  return formats.get(path.extname(String(fileName || '')).toLowerCase()) || null;
}

function isArchiveFile(fileName) {
  return archiveFormat(fileName) !== null;
}

module.exports = { archiveFormat, isArchiveFile };
