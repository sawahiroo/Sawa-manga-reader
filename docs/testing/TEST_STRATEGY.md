# Stratégie de test

La référence Vitest couvre services et logique du renderer, tests de contrats statiques, intégrations, migrations historiques et sauvegardes. Playwright couvre le lancement Electron réel et les parcours. Les campagnes E2E et mesures utilisent des profils isolés et des médias synthétiques autorisés. Les tests de migration n’opèrent pas sur le profil utilisateur actif.

| Lot | Vérifications à maintenir |
| --- | --- |
| Foundation | Typecheck, contrats runtime, tests de politique, suite Windows et package, ensuite Mint |
| Data | Transactions, fixtures anciennes, reprise, restauration, intégrité et isolation de deux profils |
| Native | Cargo et contrat Node/Electron, cas valides, corrompus, volumineux, Unicode, formats solides |
| Library tools | Numérotation irrégulière, sources incomplètes, dry-run, collisions et reprises après interruption |
| Personal | Parité des trois lecteurs, clavier/manette, états actifs et inactifs, navigation et mode privé |
| Connected | Adaptateurs avec réponses contrôlées, coupures réseau, conflits et comptes séparés, canaris autorisés |
| Vision | Corpus et licences, variabilité des cas, conservation des originaux, CPU/GPU et cache |
| Stabilisation | Windows/Mint, installation neuve et profil ancien, formats, parité visuelle et budgets mesurés |

Les preuves historiques et les mesures de ce mandat figurent dans [TEST_RESULTS](TEST_RESULTS.md) et [PERFORMANCE_BASELINE](PERFORMANCE_BASELINE.md). Les vérifications manuelles couvrent l’installation, la navigation clavier à l’écran, la manette et les points où l’automatisation ne mesure pas l’expérience réelle.
