-- GF-SEO-003 (0028) — Positionnement concurrentiel : harmonisation institutionnelle.
--
-- Objectif (mission GF-SEO-003 §5) : harmoniser le nombre de produits et les
-- informations institutionnelles sur toutes les pages, et positionner GREEN FAD
-- sur les requêtes génériques (« éditeur de logiciels », « ERP », « Mali »…)
-- de façon STRICTEMENT FACTUELLE — aucune référence, chiffre ni capacité inventé.
--
-- Contenu :
-- 1) Pied de page « Nos produits » : la liste était codée en dur dans la base
--    (10 liens) alors que les produits publiés varient (9 en production, 11 en
--    local) → liens vers des fiches non publiées (404 puis 301 depuis 0027).
--    Désormais le pied de page est RECONSTRUIT depuis les produits réellement
--    publiés — plus jamais de lien produit mort, quelle que soit la base.
-- 2) Méta accueil + page entreprise : orientation « éditeur de logiciels /
--    ingénierie informatique / Mali » (requêtes génériques mesurées dans le
--    référentiel des 50 requêtes), en restant 100 % descriptif du réel.
-- 3) FAQ : trois questions/réponses factuelles sur le positionnement d'éditeur
--    (appuyées uniquement sur les produits réels publiés en base).
--
-- Idempotent : rejouable sans effet de bord (INSERT OR IGNORE / UPDATE ciblés).

-- 1) Pied de page produits = produits réellement publiés (reconstruit à chaque application)
UPDATE footer_sections
SET content = json_object('items', (
  SELECT json_group_array(json_object('label', p.name, 'url', '/produits/' || p.slug))
  FROM (SELECT name, slug FROM products WHERE status = 'publie' AND slug IS NOT NULL AND slug != '' ORDER BY sort_order, id) p
))
WHERE section_key = 'produits';

-- 2a) Méta accueil — positionnement générique factuel (éditeur de logiciels, Mali)
UPDATE pages
SET meta_title = 'Greenfad — éditeur de logiciels et ingénierie au Mali',
    meta_description = 'Éditeur de logiciels à Bamako : PAYGFAD, QRFAD, CLOUDAf, FAD CARD. Ingénierie et transformation digitale au Mali et en Afrique.'
WHERE is_home = 1;

-- 2b) Méta page entreprise
UPDATE pages
SET meta_title = 'GREEN FAD SARL — entreprise technologique de Bamako, Mali',
    meta_description = 'GREEN FAD SARL : entreprise africaine d''ingénierie logicielle et éditeur de plateformes technologiques. Identité, vision, implantations réelles au Mali et en Afrique.'
WHERE slug = 'entreprise' AND is_home = 0;

-- 3) FAQ factuelle de positionnement (catégorie « Général »)
INSERT OR IGNORE INTO faqs (question, answer, category, sort_order, status)
VALUES (
  'GREEN FAD est-elle un éditeur de logiciels ?',
  'Oui. GREEN FAD SARL conçoit, édite et exploite ses propres plateformes logicielles — PAYGFAD (suite de gestion), QRFAD (restauration et hôtellerie), FAD CARD (carte de visite NFC), CLOUDAf (plateforme no-code et IA), Carte Santé, FEREFAD et TILE — développées et maintenues par ses équipes à Bamako. L''entreprise propose en parallèle des services d''ingénierie logicielle sur mesure pour les organisations.',
  'Général', 1, 'publie');

INSERT OR IGNORE INTO faqs (question, answer, category, sort_order, status)
VALUES (
  'GREEN FAD propose-t-elle des logiciels de gestion pour les organisations africaines ?',
  'Oui. La suite PAYGFAD regroupe des modules de gestion (ERP, Finance, School, Energy, Agro) conçus pour les organisations africaines, avec fonctionnement hors-ligne et paiements Mobile Money (Orange Money, Wave, MTN, Moov). Une démonstration peut être demandée depuis la page contact.',
  'Général', 2, 'publie');

INSERT OR IGNORE INTO faqs (question, answer, category, sort_order, status)
VALUES (
  'Quels secteurs d''activité les produits GREEN FAD couvrent-ils ?',
  'Les plateformes GREEN FAD couvrent des secteurs réels d''activité : restauration et hôtellerie (QRFAD, L''Amitié Fad), santé (Carte Santé), éducation (module School de PAYGFAD), commerce et e-commerce (FEREFAD), fintech et paiements (SARAPAY, WARIPAY), développement logiciel et cloud (CLOUDAf), réseautage professionnel (FAD CARD) et médias sociaux (TILE). La page Secteurs d''activité détaille chaque domaine.',
  'Général', 3, 'publie');
