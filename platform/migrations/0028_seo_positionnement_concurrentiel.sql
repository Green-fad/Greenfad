-- GF-SEO-003 (0028, rév. 2 après revue finale) — Positionnement concurrentiel.
--
-- Objectif (mission GF-SEO-003 §5) : harmoniser les informations institutionnelles
-- et positionner GREEN FAD sur les requêtes génériques, de façon STRICTEMENT
-- FACTUELLE — aucune référence, chiffre ni capacité inventé.
--
-- Révision 2 (revue finale du 30/12/2026) — trois corrections de la révision 1 :
--   a) Footer : construction du JSON par concaténation de chaînes (json_group_array
--      renvoie TOUJOURS un texte JSON valide) — la révision 1 (json_object imbriqué)
--      était ré-encodée en chaîne sur certains moteurs SQLite, cassant le rendu.
--   b) FAQ : INSERT ... SELECT ... WHERE NOT EXISTS (vraie idempotence) — la
--      révision 1 (INSERT OR IGNORE) dupliquait les 3 questions à chaque rejeu,
--      la table faqs n'ayant pas de contrainte UNIQUE sur question.
--   c) FAQ secteurs : SARAPAY retiré de la réponse (produit non publié en
--      production — sa fiche est redirigée en 301 ; ne jamais citer un produit
--      que le visiteur ne peut pas consulter). Méta entreprise raccourcie (<175).
--
-- NOTE FONDATEUR (R2 de la revue) : la section pied de page « Nos produits » devient
-- GÉNÉRÉE depuis les produits publiés — toute modification manuelle de cette section
-- dans l'admin sera écrasée au prochain déploiement (par conception : plus jamais de
-- lien produit mort). Les autres sections du pied de page restent manuelles.
--
-- Idempotent : rejouable sans effet de bord. Réversible : voir §revert en fin de fichier.

-- 1) Pied de page produits = produits réellement publiés (reconstruit à chaque application)
UPDATE footer_sections
SET content = '{"items":' || (
  SELECT json_group_array(json_object('label', p.name, 'url', '/produits/' || p.slug))
  FROM (SELECT name, slug FROM products WHERE status = 'publie' AND slug IS NOT NULL AND slug != '' ORDER BY sort_order, id) p
) || '}'
WHERE section_key = 'produits';

-- 2a) Méta accueil — positionnement générique factuel (éditeur de logiciels, Mali)
UPDATE pages
SET meta_title = 'Greenfad — éditeur de logiciels et ingénierie au Mali',
    meta_description = 'Éditeur de logiciels à Bamako : PAYGFAD, QRFAD, CLOUDAf, FAD CARD. Ingénierie et transformation digitale au Mali et en Afrique.'
WHERE is_home = 1;

-- 2b) Méta page entreprise
UPDATE pages
SET meta_title = 'GREEN FAD SARL — entreprise technologique de Bamako, Mali',
    meta_description = 'Entreprise africaine d''ingénierie logicielle et éditeur de plateformes technologiques : identité, vision et implantations réelles.'
WHERE slug = 'entreprise' AND is_home = 0;

-- 3) FAQ factuelles de positionnement (idempotentes via WHERE NOT EXISTS)
INSERT INTO faqs (question, answer, category, sort_order, status)
SELECT 'GREEN FAD est-elle un éditeur de logiciels ?',
       'Oui. GREEN FAD SARL conçoit, édite et exploite ses propres plateformes logicielles — PAYGFAD (suite de gestion), QRFAD (restauration et hôtellerie), FAD CARD (carte de visite NFC), CLOUDAf (plateforme no-code et IA), Carte Santé, FEREFAD et TILE — développées et maintenues par ses équipes à Bamako. L''entreprise propose en parallèle des services d''ingénierie logicielle sur mesure pour les organisations.',
       'Général', 1, 'publie'
WHERE NOT EXISTS (SELECT 1 FROM faqs WHERE question = 'GREEN FAD est-elle un éditeur de logiciels ?');

INSERT INTO faqs (question, answer, category, sort_order, status)
SELECT 'GREEN FAD propose-t-elle des logiciels de gestion pour les organisations africaines ?',
       'Oui. La suite PAYGFAD regroupe des modules de gestion (ERP, Finance, School, Energy, Agro) conçus pour les organisations africaines, avec fonctionnement hors-ligne et paiements Mobile Money (Orange Money, Wave, MTN, Moov). Une démonstration peut être demandée depuis la page contact.',
       'Général', 2, 'publie'
WHERE NOT EXISTS (SELECT 1 FROM faqs WHERE question = 'GREEN FAD propose-t-elle des logiciels de gestion pour les organisations africaines ?');

INSERT INTO faqs (question, answer, category, sort_order, status)
SELECT 'Quels secteurs d''activité les produits GREEN FAD couvrent-ils ?',
       'Les plateformes GREEN FAD couvrent des secteurs réels d''activité : restauration et hôtellerie (QRFAD, L''Amitié Fad), santé (Carte Santé), éducation (module School de PAYGFAD), commerce et e-commerce (FEREFAD), paiements (WARIPAY), développement logiciel et cloud (CLOUDAf), réseautage professionnel (FAD CARD) et médias sociaux (TILE). La page Secteurs d''activité détaille chaque domaine.',
       'Général', 3, 'publie'
WHERE NOT EXISTS (SELECT 1 FROM faqs WHERE question = 'Quels secteurs d''activité les produits GREEN FAD couvrent-ils ?');

-- ═══ REVERT (documenté — à exécuter uniquement sur décision fondateur, jamais automatiquement) ═══
-- La migration est additive : le retour arrière applicatif passe par git revert du
-- commit de fusion (le pipeline redéploie l'état antérieur). Pour la base, si un
-- retour ciblé du contenu est souhaité SANS Time Travel :
--   DELETE FROM faqs WHERE question IN ('GREEN FAD est-elle un éditeur de logiciels ?',
--     'GREEN FAD propose-t-elle des logiciels de gestion pour les organisations africaines ?',
--     'Quels secteurs d''activité les produits GREEN FAD couvrent-ils ?');
--   UPDATE pages SET meta_title=NULL, meta_description=NULL WHERE is_home=1;  -- retombe sur les valeurs de repli du code
--   (le pied de page se régénère de toute façon à chaque application future ;
--    pour figer une liste manuelle : Admin → Pied de page → section « Nos produits »)
-- Aucune donnée métier (produits, articles, pages, médias) n'est touchée par 0028.
