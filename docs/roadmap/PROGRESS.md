# Avancement

Dernière mise à jour le 10 décembre 2026. **Foundation clôturée.** L’[audit de phase 0](../audit/PHASE_0_CHECKPOINT.md) est validé. Branche `codex/sawa-architecture-migration` au départ de `12ae440`.

Le [registre](TASK_REGISTRY.md) recense **19 tâches validées sur 56**, dont treize sur treize en Foundation. La CI hébergée et les deux installations NSIS sur des VM Windows neuves sont validées. [Checkpoint Foundation](../audit/PHASE_1_CHECKPOINT.md)

La révision qualifiée passe 418 tests par job CI sous Windows et Ubuntu 24.04. Les campagnes locales ont passé 36 scénarios Playwright Windows et 13 scénarios sur les binaires Windows. Sous Linux Mint 22.3 avec Xvfb, le paquet npm passe 12 scénarios et le paquet pnpm en passe 4. La session Cinnamon installée reste à éprouver. [Résultats de vérification](../testing/TEST_RESULTS.md)

Les parcours historiques et les fonctionnalités nouvelles sont détaillés dans le [registre fonctionnel](FEATURE_REGISTRY.md). Le [plan de migration](../migration/MIGRATION_PLAN.md) conserve l’autorité du stockage existant jusqu’à une bascule vérifiée.

Les risques restants concernent le dialogue de consentement UAC, les avis de l’outillage et la future coexistence JSON/SQLite. [Risques](RISKS.md) [Prochaines étapes](NEXT_STEPS.md)
