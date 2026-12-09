<!-- coderabbit-ai-generated:v1 -->

# Sauvegarde & export

Dans **Paramètres → Sauvegardes**, l’administrateur peut télécharger un classeur complet ou choisir une table et, si le filtre est proposé, une période. Les dates de début et de fin sont incluses et interprétées à Casablanca. Sans période, les lignes dont la date est inconnue sont incluses. Le rappel de sept jours se base sur le dernier téléchargement complet lancé par le compte courant dans ce navigateur.

Conservez le fichier dans un dossier chiffré ou un espace de sauvegarde privé avec accès réservé. Le classeur contient des données personnelles. Vérifiez que le fichier s’ouvre et contrôlez les compteurs de la feuille **Résumé** avant de considérer la copie comme effectuée.

## Périmètre et limites

Le classeur conserve les identifiants et clés étrangères, mais sert avant tout à consulter et exporter les données métier. Les mots de passe, signatures, fichiers, liens privés, journaux techniques et notifications du site public sont exclus. Les pièces jointes ne sont pas restaurables depuis leurs métadonnées. Les dates et heures sont présentées en texte ; les montants sont numériques. Les identifiants, entiers de grande taille et valeurs JSON restent en texte.

Une table manquante ou protégée empêche un classeur annoncé comme complet. Le message indique les tables concernées ; vous pouvez toujours exporter individuellement les tables autorisées. L’export refuse les fichiers au-delà de 4 Mio, les classeurs dépassant 75 000 lignes de données ou le budget de traitement, et les cellules dépassant 32 767 caractères. Il n’envoie pas de fichier tronqué.

## Copie PostgreSQL avec la CLI Supabase

Suivez le [guide Supabase](https://supabase.com/docs/guides/platform/backups) et la [référence db dump](https://supabase.com/docs/reference/cli/supabase-db-dump). Depuis un répertoire privé hors du dépôt, connectez la CLI et liez le projet auquel vous avez accès :

```sh
supabase login
supabase link --project-ref VOTRE_REFERENCE_PROJET
supabase db dump --linked --role-only -f roles.sql
supabase db dump --linked -f schema.sql
supabase db dump --linked --data-only --use-copy -f donnees.sql
```

Le dump par défaut ne contient ni les données ni les rôles personnalisés : gardez les trois fichiers ensemble. La CLI exclut notamment les schémas gérés comme auth et storage par défaut. Sauvegardez les objets Storage séparément via un accès autorisé. Rangez les dumps dans le même espace chiffré et prévoyez un essai de restauration sur un projet distinct avant toute opération en production.
