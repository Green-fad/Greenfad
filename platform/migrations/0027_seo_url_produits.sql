-- GF-SEO-001 (0027) — Protection des URL produits indexées + meta « Produits » actualisée.
--
-- Contexte (audit 2026-12-30) :
-- 1. En production, NIAFAD et SARAPAY ne sont plus publiés (état réel : non publiés),
--    mais le pied de page du site et d'anciens liens externes pointent encore vers
--    /produits/niafad et /produits/sarapay → 404 sur chaque page du site.
--    Règle fondatrice « ne jamais laisser mourir une URL indexée » : redirection 301
--    vers le portail produits. CONDITIONNELLE : si le produit est (re)publié un jour,
--    aucune redirection n'est créée (et celle-ci peut être supprimée dans
--    Admin → SEO & Redirections 301).
-- 2. La meta description de /produits (content_overrides.seo) liste
--    « FAD CARD, QRFAD, FereFad » — obsolète : CLOUDAf et PAYGFAD, produits actuels
--    majeurs, en sont absents. Mise à jour chirurgicale par json_set (idempotent,
--    sans écraser d'autres clés ; sans effet si la clé n'existe pas).
-- Aucune suppression d'URL : uniquement des redirections et une mise à jour éditoriale.

-- 1. Redirections 301 conditionnelles (créées seulement si le produit n'est pas publié)
INSERT INTO redirects (from_path, to_path, code, is_active)
SELECT '/produits/niafad', '/produits', 301, 1
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug = 'niafad' AND status = 'publie')
  AND NOT EXISTS (SELECT 1 FROM redirects WHERE from_path = '/produits/niafad');

INSERT INTO redirects (from_path, to_path, code, is_active)
SELECT '/produits/sarapay', '/produits', 301, 1
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug = 'sarapay' AND status = 'publie')
  AND NOT EXISTS (SELECT 1 FROM redirects WHERE from_path = '/produits/sarapay');

-- 2. Meta description de /produits alignée sur le portefeuille réel (json_set, idempotent)
UPDATE settings
SET value = json_set(
  value,
  '$.seo."/produits".description',
  'CLOUDAf, PAYGFAD, FAD CARD, QRFAD, FEREFAD, TILE, WARIPAY : les plateformes technologiques conçues et éditées par GREEN FAD, ingénierie logicielle à Bamako (Mali).'
)
WHERE key = 'content_overrides'
  AND json_extract(value, '$.seo."/produits".description') IS NOT NULL;
