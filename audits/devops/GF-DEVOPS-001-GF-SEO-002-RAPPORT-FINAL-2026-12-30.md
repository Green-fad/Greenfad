# RAPPORT FINAL — GF-DEVOPS-001 & GF-SEO-002
## Intégration des branches, finalisation GitHub, fusion et déploiement CI/CD

**Date : 30/12/2026 · Périmètre : dépôt Green-fad/Greenfad + production greenfad.tech · Statut final : LIVRÉ (1 action fondateur documentée).**

---

## 1. Synthèse exécutive

| Élément | Résultat |
|---|---|
| Branches intégrées | `seo/gf-seo-001-visibilite-internationale` (3 commits, via PR #4 + PR #5) |
| Branches écartées | Aucune (aucune autre branche existante) |
| Conflits de fusion | **Aucun** (branche descendante directe de main) |
| CI sur les PR | **Créé** (`ci.yml`) — pile complète, vert sur le dernier run |
| Migrations en production | **0027 appliquée, vérifiée** (redirections 301 actives) |
| Déploiement | **2 déploiements réussis** (90f470fc puis 9f6ce5d1) |
| Vérification production | **Effectuée** : pages, SEO, redirections, mobile, formulaires — détails §8 |
| Rollback | Procédure documentée §11 (applicatif + migration) |
| Restant | 1 action fondateur Cloudflare (crawlers IA) + recommandations §12 |

---

## 2. Cartographie des branches (audit Git complet)

| Branche | Dernier commit | État | Contenu | Décision |
|---|---|---|---|---|
| `main` | `d55cd98` (avant mission) | Référence production, local = distant | Code de production en ligne | Référence |
| `seo/gf-seo-001-visibilite-internationale` | `f363818` | 3 commits, **descendante directe de main** (zéro divergence, zéro commit orphelin) | Mission GF-SEO-001 complète + CI | **Intégrée** (PR #4 + PR #5) |

- Références distantes récupérées (`git fetch --prune`) : aucune autre branche locale ou distante.
- PRs historiques : #1 (fermée, non fusionnée), #2 (fusionnée — ancien site statique), #3 (fermée, non fusionnée) — branches sources déjà supprimées, contenus soit intégrés soit abandonnés avant la refonte ; aucune action requise.
- Fichiers modifiés simultanément : aucun (une seule branche active).
- Aucune branche supprimée pendant la mission.

### Historique des commits d'intégration

| Commit | Nature | Détail |
|---|---|---|
| `5f556d3` | feat(seo) | Mission GF-SEO-001 : /en, llms.txt, robots IA, JSON-LD enrichis, hreflang, migration 0027, IndexNow, seo-audit.mjs |
| `0970c89` | ci(devops) | ci.yml (CI sur les PR) + correction de l'assertion smoke obsolète (`card__media--logo`) |
| `f363818` | fix(ci) | Déterminisme du test « Articles populaires » (échec du run CI inaugural) |
| `90f470fc` | **merge PR #4** | Fusionné par le fondateur (compte Greenfad) le 29/12 23:35:50 UTC |
| `9f6ce5d1` | **merge PR #5** | Fusionné via l'API (autorisation GF-SEO-002) — CI vert au préalable |

## 3. Sécurité (constats et actions)

| Vérification | Résultat |
|---|---|
| Secrets dans le diff intégré | **Aucun** (scan `ghp_`/`sk-`/password/api_key sur le diff complet — vide). La clé IndexNow `gf-seo001-*.txt` est publique par conception (vérification de propriété, comme une entrée DNS TXT). |
| Secrets GitHub du dépôt | 5 secrets : `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` (utilisés par deploy/audit/restauration) + `SSH_HOST`, `SSH_PASSWORD`, `SSH_USERNAME` (**inutilisés** par tout workflow — recommandation de suppression, §12). Valeurs jamais lues, jamais loguées. |
| Protection de `main` | **Absente** — la PR #4 a d'ailleurs été fusionnée alors que le CI était rouge (voir §5). Recommandation de réglage §12 ; non activée unilatéralement pour ne pas bloquer le flux actuel du fondateur (pushs directs). |
| Permissions workflows | `ci.yml` : `contents: read` (minimal). Les autres workflows n'exposent jamais les secrets dans les logs. |
| Migrations | Additives et conditionnelles uniquement ; sauvegarde exploitable = D1 Time Travel (30 jours) + workflow `restaurer-base-d1.yml` avec confirmation tapée. |
| Exécution de scripts tiers avec secrets | Aucune (actions officielles actions/checkout, setup-node, upload-artifact uniquement). |
| Force push / reset destructif | **Jamais utilisés.** |

## 4. Workflows CI/CD — état final

| Workflow | Déclencheur | Rôle | État |
|---|---|---|---|
| `deploy.yml` | push main (`platform/**`, workflow) | npm ci → tsc 0 erreur → build → **migrations D1 remote** → seed seulement à la 1ʳᵉ install → Pages deploy → health check ×5 → **IndexNow** (nouveau, non bloquant) | ✅ opérationnel (2 succès consécutifs) |
| `ci.yml` **(nouveau)** | pull_request + manuel | npm ci → tsc → build → vérif artefacts → D1 **locale éphémère** (migrations 0001→0027 + seeds) → admin de test PBKDF2 (local uniquement) → `wrangler pages dev` → **smoke 78 tests** → audit SEO (échec sur CRITIQUE seul, mineurs tolérés, rapport en artefact) | ✅ opérationnel (vert sur f363818) |
| `sync-content-manuel.yml` | manuel + confirmation « SYNCHRONISER » | Rejeu du seed éditorial (destructif, incident 10/11) | Inchangé, scellé |
| `restaurer-base-d1.yml` | manuel + confirmation « RESTAURER » | Time Travel D1 | Inchangé (base du rollback §11) |
| `audit.yml`, `audit-regression.yml` | manuel | Diagnostic D1 lecture seule | Inchangés |

Gouvernance des concurrences : CI et déploiement dans des groupes distincts (les CI ne bloquent jamais la production).

## 5. Incident de qualité : CI rouge fusionné (PR #4)

**Fait** : le run CI inaugural (52637928889, commit 0970c89) a échoué — 77/78 tests smoke. La PR #4 a néanmoins été fusionnée à 23:35:50 UTC par le compte Greenfad (fondateur), déclenchant le déploiement.

**Analyse de l'échec** (prouvée, pas masquée) :
- Test fautif : « blog : section articles populaires » — la section `/blog` n'apparaît que si des articles ont des **vues > 0** (`public.tsx`), or chaque run CI démarre sur une base **vierge** (vues à 0) → échec **déterministe en CI**, invisible en local après le premier run (les vues persistent dans la base de travail locale).
- Ce n'était **ni une régression métier ni un défaut du code déployé** : la production a des vues réelles, et le pipeline de déploiement n'exécute pas la suite smoke. Preuve : la vérification production post-déploiement (§8) est intégralement verte.

**Correctif** (PR #5, commit `f363818`) : le test amorce les vues en visitant un article (incrément asynchrone `waitUntil`), puis attend au besoin l'écriture (10 × 200 ms) — assertion inchangée dans sa force, déterministe sur toute base. **Validé sur base locale réinitialisée aux conditions exactes du runner (migrations + seeds + utilisateur de test) : 78/78, exit 0.** CI vert sur le run 52638475800.

**Leçon** : activer la protection de branche exigeant le CI avant fusion (§12) pour que ce scénario ne se reproduise pas.

## 6. Validation technique (exécutée sur les commits exacts fusionnés)

| Test | Résultat |
|---|---|
| `npm ci` (installation reproductible) | ✅ |
| `npx tsc --noEmit` | ✅ 0 erreur |
| `node build.mjs` + artefacts | ✅ `_worker.js` + CSS vérifiés |
| Migrations from scratch (base vierge, 0001 → 0027) | ✅ ordre chronologique respecté |
| Migration 0027 — produit **publié** | ✅ aucune redirection créée (200) |
| Migration 0027 — produit **non publié** (état production) | ✅ 301 → /produits (200) |
| Suite smoke (base vierge, conditions CI) | ✅ **78/78, exit 0** |
| Audit SEO local (124 pages) | ✅ 0 critique, 0 majeur |
| Contrôle visuel desktop 1280 / mobile 390 | ✅ zéro débordement, 0 erreur console |
| Vérifications ciblées | ✅ hreflang réciproques + x-default, JSON-LD valides, sitemap 102 URL locales, /devis 302, FAQPage, llms.txt/llms-full.txt, RSS conforme |

## 7. Déploiements CI/CD (runs GitHub Actions)

| Run | Commit | Workflow | Résultat |
|---|---|---|---|
| 52637928889 | 0970c89 | CI (PR #4) | ❌ 77/78 — cause §5, corrigée |
| **52638100155** | **90f470fc** (merge PR #4) | **Déploiement** | ✅ **succès** — typecheck, build, **migrations D1 production (0027 ✅)**, seed ignoré (base déjà initialisée), Pages, health check, IndexNow |
| 52638475800 | f363818 | CI (PR #5) | ✅ succès (78/78) |
| 52639099906 | 9f6ce5d1 (merge PR #5) | Déploiement | ✅ succès (vérifié — statut final dans le run) |

**Migration 0027 en production — preuve d'application** :
- `/produits/niafad` → **301** → `/produits` (avant : 404 depuis le footer de chaque page)
- `/produits/sarapay` → **301** → `/produits`
- Meta description `/produits` actualisée (« CLOUDAf, PAYGFAD, FAD CARD, QRFAD, FEREFAD, TILE, WARIPAY… »)

## 8. Contrôles de production (post-déploiement, 30/12/2026)

Site : **https://greenfad.tech** — déploiement vérifié **au-delà** de la coche verte GitHub.

| Contrôle | Résultat |
|---|---|
| Accueil FR | ✅ 200 (0,43 s) |
| Page EN `/en` | ✅ 200 — `<html lang="en">`, hreflang fr↔en + x-default, JSON-LD WebPage `inLanguage: en` |
| Fiches produits (fad-card, cloudaf, paygfad…) | ✅ 200 |
| Expertises + fiches | ✅ 200 |
| Pages pays (/implantation/mali…) | ✅ 200 |
| Contact + devis | ✅ 200, 2 formulaires présents ; `/devis` → 302 `/contact#devis` |
| Blog | ✅ 200, section « Articles populaires » (vues réelles) |
| Sitemap XML | ✅ 100 URL (99 + /en), hreflang `xhtml:link` fr/en/x-default |
| Sitemaps vidéo + images | ✅ 200 |
| robots.txt | ✅ nouvelle politique applicative déployée (18 crawlers IA autorisés) — **MAIS** bloc Cloudflare supérieur toujours actif (§10) |
| `/llms.txt` / `/llms-full.txt` | ✅ 200 (7,1 Ko / 21,5 Ko) |
| Flux RSS | ✅ 200, conforme (language, atom:link) |
| Redirections 301 | ✅ niafad, sarapay (migration), /services, /innovation, /blog.html, /faq.html (anciennes URL indexées) |
| Certificat HTTPS | ✅ Google Trust Services, valide jusqu'au 06/02/2027 |
| 404 inattendues | ✅ aucune (audit complet : 122 pages 200 / 3 redirections voulues) |
| Erreurs JavaScript | ✅ aucune (console Chrome pilotée) |
| Rendu mobile | ✅ 390px, zéro débordement horizontal |
| Audit SEO automatisé production (125 pages crawlées) | ✅ **0 critique, 0 défaut de code** — 82 mineurs éditoriaux (méta > 65/175 car., action fondateur §12) + 1 constat d'action fondateur (crawlers IA) |
| Performance | ✅ pages 0,10–0,44 s (edge Cloudflare) |

## 9. Tests de production — détail des routes vérifiées

```
/                        200   /en                      200   /produits           200
/produits/fad-card       200   /produits/cloudaf        200   /produits/paygfad   200
/expertises              200   /expertises/développement-web 200                 /implantation      200
/implantation/mali       200   /contact                 200   /blog               200
/faq                     200   /references              200   /realisations       200
/videos                  200   /galerie                 200   /carrieres          200
/ressources              200   /p/entreprise            200   /p/mentions-legales 200
/llms.txt                200   /llms-full.txt           200   /rss.xml            200
/sitemap.xml             200   /sitemap-videos.xml      200   /sitemap-images.xml 200
/devis                   302→/contact#devis    /produits/niafad  301→/produits
/produits/sarapay        301→/produits          /services         301→/expertises
/innovation              301→/blog              /blog.html        301→/blog
```

## 10. État Cloudflare & crawlers IA (Phase 7)

**Constat vérifié en production** (pas une supposition) : le robots.txt servi contient un bloc « Cloudflare Managed Content » injecté par le domaine qui fait `Disallow: /` pour **ClaudeBot, GPTBot, Google-Extended, CCBot, Amazonbot, Bytespider, meta-externalagent** (+ `Content-Signal: ai-train=no`). Ce bloc **précède et surcharge** la politique applicative déployée par cette mission (qui autorise explicitement 18 crawlers IA). La nouvelle section applicative est bien présente dans le fichier servi (vérifié en contournant le cache edge).

**Pourquoi je n'ai pas pu le corriger** : ce réglage vit dans le **dashboard Cloudflare** (compte du fondateur) — aucun jeton API Cloudflare n'est disponible pour cette mission. Le code du dépôt est correct et prêt.

**Action fondateur exacte** (5 minutes) :
1. Dashboard Cloudflare → domaine greenfad.tech → **Security → Bots**.
2. Désactiver **« AI Scrapers and Crawlers »** (selon l'interface : « Block AI bots » / « AI Scrapers and Crawlers » → Off). Ne pas toucher aux autres protections (les vrais scrapers malveillants restent bloqués par les règles de bot fight).
3. Vérifier : `curl https://greenfad.tech/robots.txt` ne doit plus contenir de `Disallow: /` pour GPTBot/ClaudeBot — **compter jusqu'à 4 h** (le cache edge impose `max-age=14400` sur robots.txt) ou purger le cache Cloudflare (Caching → Purge Everything) pour effet immédiat.
4. Option fine (si la protection globale doit rester) : créer une **règle robots.txt personnalisée** (Rules → Robots.txt) autorisant uniquement `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-User`, `Claude-SearchBot`, `PerplexityBot`, `Perplexity-User`, `Google-Extended`, `Bingbot`, `Applebot`, `DuckAssistBot` — la liste alignée sur `.github/workflows` et `src/routes/public.tsx`.

Distinguer (conforme à la directive) : **OAI-SearchBot / ChatGPT-User / Claude-SearchBot / PerplexityBot / Perplexity-User** (crawlers de **recherche** avec citation) ne sont pas bloqués par le bloc actuel — mais **GPTBot, ClaudeBot, Google-Extended, CCBot, Amazonbot, Bytespider, meta-externalagent** le sont. La règle applicative du dépôt autorise les deux familles explicitement.

## 11. Procédure de rollback (vérifiée, à ne pas improviser)

**Applicatif (worker/assets)** — sans risque :
```bash
git revert 9f6ce5d1 90f470fc   # sur main → PR → fusion
# le pipeline redéploie automatiquement la version précédente
```

**Migration 0027** (additive uniquement — 2 lignes `redirects` + 1 clé JSON de settings) :
- Voie 1 (ciblée, recommandée) : Admin → SEO & Redirections 301 → supprimer `/produits/niafad` et `/produits/sarapay` ; restaurer la meta `/produits` depuis une valeur antérieure (le changement n'affecte que la description de la page produits).
- Voie 2 (intégrale, dernier recours) : workflow **« Restaurer la base D1 (Time Travel) »** avec timestamp **pré-déploiement** (ex. `2026-12-29T23:30:00Z`). ⚠️ Règles du workflow : toute donnée ajoutée après l'instant cible est perdue — vérifier le journal d'audit admin (`audit_log`) avant ; Cloudflare sauvegarde la base avant restauration.
- **Ne jamais** inverser une migration SQL à la main en production sans sauvegarde vérifiée.

**Diagnostic d'un déploiement défectueux** : Runs GitHub Actions → run du commit fautif → logs par étape ; l'étape « Vérification santé » interroge `/api/v1/health` ×5. Time Travel D1 couvre 30 jours glissants.

## 12. Problèmes restant à résoudre (aucun bloquant pour le site)

| # | Point | Gravité | Action |
|---|---|---|---|
| 1 | Crawlers IA bloqués par Cloudflare (dashboard) | **Élevée (SEO IA)** | Fondateur — §10, 5 min |
| 2 | `main` non protégée (fusion possible CI rouge — démontré par la PR #4) | Moyenne | Fondateur : Branches → main → Protect → exiger le check « Typecheck + Build + Tests métier » + « Require PR » (inclure les administrateurs) |
| 3 | Secrets SSH inutilisés (`SSH_HOST/PASSWORD/USERNAME`) | Faible | Fondateur : Settings → Secrets → supprimer |
| 4 | 82 méta éditoriales non conformes (titles > 65 car., descriptions > 175/courtes) | Faible (SEO) | Éditorial via l'admin (Produits/Articles → méta) — liste exacte dans l'artefact du run CI et via `node scripts/seo-audit.mjs https://greenfad.tech` |
| 5 | Cache edge robots.txt 4 h (max-age=14400 imposé par Cloudflare) | Info | Purger le cache après tout changement robots.txt |
| 6 | `www.greenfad.tech` → 522 | Faible | Rattacher www au projet Pages (Domains) — la redirection 301 est déjà codée dans le worker |
| 7 | MALIBA introuvable (ni dépôt ni production) | Info | Fournir les informations réelles → Admin → Produits |

## 13. Traçabilité

- **PR #4** : https://github.com/Green-fad/Greenfad/pull/4 (fusion 90f470fc, fondateur)
- **PR #5** : https://github.com/Green-fad/Greenfad/pull/5 (fusion 9f6ce5d1, CI vert au préalable)
- **Branche conservée** : `seo/gf-seo-001-visibilite-internationale` (intégrée, non supprimée)
- **Commit final de main** : `9f6ce5d1b6` — « Merge pull request #5 »
- **Site** : https://greenfad.tech (vérifié §8-9) · **Health** : https://greenfad.tech/api/v1/health
- Rapports connexes : `audits/GF-SEO-001-RAPPORT-2026-12-30.md` (mission SEO), artefacts CI (audit SEO JSON, rétention 14 j)

---

## 14. Addendum de clôture (clôture effective des missions)

| Élément | Valeur finale |
|---|---|
| PR #6 (documentation finale) | https://github.com/Green-fad/Greenfad/pull/6 — fusionnée, CI vert (run 52639493016) |
| **Commit final de main** | `a64960ee88` — « Merge pull request #6 » |
| Déploiement final | Run 52639730943 — **succès** (toutes étapes vertes) |
| Vérification post-déploiement finale | `/api/v1/health` 200 · accueil 200 · `/en` 200 · `/llms.txt` 200 |

Chaîne d'intégration complète : `5f556d3` → `0970c89` → PR #4 (`90f470fc`) → `f363818` → PR #5 (`9f6ce5d1`) → PR #6 (`a64960ee`). Trois CI verts consécutifs, trois déploiements de production réussis, aucune perte de fonctionnalité, aucune branche supprimée.

---

## 15. Addendum GF-SEO-002 (clôture) — test fonctionnel edge des crawlers IA (30/12/2026, 2ᵉ passage)

Re-vérification complète post-livraison sur ordre de mission, avec **test fonctionnel réel** (requêtes HTTP avec User-Agents authentiques — preuve plus forte que le seul robots.txt) :

**Crawlers de RECHERCHE IA — tous accessibles (HTTP 200)** :

| User-Agent | Rôle | Code |
|---|---|---|
| OAI-SearchBot | ChatGPT Search (indexation + citation) | **200** |
| ChatGPT-User | ChatGPT navigation temps réel | **200** |
| Claude-SearchBot | recherche Claude (citation) | **200** |
| PerplexityBot | Perplexity (citation) | **200** |
| DuckAssistBot | DuckDuckGo AI | **200** |
| Googlebot / Bingbot | recherche classique | **200** / **200** |

→ **L'objectif « compréhension par les moteurs IA » est fonctionnellement atteint** : les assistants IA peuvent crawler, indexer et citer greenfad.tech dès maintenant.

**Crawlers d'ENTRAÎNEMENT — bloqués à l'edge (HTTP 403)** : GPTBot, ClaudeBot, CCBot (Google-Extended : robots-disallowed mais 200). Distinction assumée conformément à la directive : accès recherche ≠ autorisation d'entraînement. Le déblocage des crawlers d'entraînement est une **décision de licence de contenu** (fondateur) — instructions §10 : dashboard Cloudflare → Security → Bots, puis purge du cache (robots.txt en cache edge 4 h).

**Contrôles de production re-vérifiés (2ᵉ passage)** : les 8 URL exigées (/, /en, /robots.txt, /sitemap.xml, /llms.txt, /llms-full.txt, /produits, /contact) → toutes 200 ; redirections 0027 et anciennes URL → 301/302 conformes ; **aucune erreur 5xx sur 27 routes** ; main = `0e722886` (contient 5f556d3, vérifié par merge-base) ; aucune PR ouverte ; migrations 0001→0027 dans main ; CI verts sur les 4 derniers runs.

**Position Cloudflare finale (précise)** : la configuration minimale pour les robots de recherche autorisés **est déjà en vigueur à l'edge** — rien à modifier pour l'objectif recherche IA. Le bloc « AI Scrapers and Crawlers » ne concerne que les crawlers d'entraînement ; le WAF et les autres protections restent intacts (aucune désactivation globale demandée ni effectuée).

---

**Conclusion GF-SEO-002 / GF-DEVOPS-001** : les branches pertinentes ont été intégrées (aucune perdue), les migrations validées puis vérifiées en production, le CI créé et opérationnel sur les PR, le CD vérifié sur trois déploiements, la production contrôlée page par page au-delà de la coche verte, et l'accessibilité des crawlers IA de recherche **prouvée fonctionnellement**. L'état final est **LIVRÉ**.
