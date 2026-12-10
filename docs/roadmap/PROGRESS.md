# Avancement

Dernière mise à jour le 10 décembre 2026. **Foundation en qualification finale.** L’[audit de phase 0](../audit/PHASE_0_CHECKPOINT.md) est validé. Branche locale `codex/sawa-architecture-migration` au départ de `12ae440`.

Le [registre](TASK_REGISTRY.md) recense **17 tâches validées sur 56**, dont onze sur treize en Foundation. Les frontières IPC, le contrôle d’accès aux médias, le premier contrat typé, les modules du main et du renderer, la file de travaux et les paquets ont leurs preuves. La validation NSIS en VM et la CI hébergée restent ouvertes. [Checkpoint Foundation](../audit/PHASE_1_CHECKPOINT.md)

Le candidat passe 417 tests sous Windows et Ubuntu 24.04, 36 scénarios Playwright Windows et 13 scénarios sur les binaires Windows. Sur le système de fichiers de Linux Mint 22.3 sous Xvfb, le paquet npm passe 12 scénarios et le paquet pnpm en passe 4. La validation de la session Cinnamon installée reste ouverte. [Résultats de vérification](../testing/TEST_RESULTS.md)

Les parcours historiques et les fonctionnalités nouvelles sont détaillés dans le [registre fonctionnel](FEATURE_REGISTRY.md). Le [plan de migration](../migration/MIGRATION_PLAN.md) conserve l’autorité du stockage existant jusqu’à une bascule vérifiée.

Les risques restants comprennent la validation de l’élévation et des écritures de l’installateur sous Windows, les avis de l’outillage et la future coexistence JSON/SQLite. Voir [risques](RISKS.md) et [prochaines étapes](NEXT_STEPS.md).
