# Fixtures d’archives

Les images de ce dossier sont des rectangles synthétiques générés avec Sharp. Les deux pages font 2 et 10 pixels de large pour vérifier leur ordre et leur décodage. Le chemin interne `pages 日本語` et les noms `2 é.png` et `10 é.png` éprouvent le passage des caractères entre Node, Rust et Electron.

- `comic-rar4.rar` contient des PNG compressés en RAR4 avec l’outil RAR 6.24 et les options `-ma4 -m5 -s-`.
- `comic-solid.rar` contient les deux PNG et une note texte, compressés en un bloc RAR5 par RAR 7.23 avec `-ma5 -m3 -s -md1m`.
- `comic-solid.7z` contient les deux PNG et la note dans un bloc LZMA2 créé par 7-Zip 26.01 avec `-m0=LZMA2 -ms=on`.
- Les deux archives `page-limit` contiennent chacune un faux fichier `large.png` de 97 Mio rempli de zéros. La limite intervient avant le décodage de l’image.
- `solid-limit.7z` contient ces petites pages et trois fichiers de 90 Mio remplis de zéros dans un seul bloc LZMA2. La limite concerne le bloc entier.
- Les fichiers `encrypted-header` contiennent le même petit corpus avec un en-tête chiffré. Le mot de passe de fixture est `fixture-public`.
