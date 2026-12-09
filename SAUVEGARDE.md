<!-- coderabbit-ai-generated:v1 -->

# Sauvegarde & export

Dans **Paramètres → Sauvegardes**, l’administrateur peut télécharger un classeur complet ou choisir une table et, si le filtre est proposé, une période. Les dates de début et de fin sont incluses et interprétées à Casablanca. Sans période, les lignes dont la date est inconnue sont incluses. Le rappel de sept jours se base sur le dernier téléchargement complet lancé par le compte courant dans ce navigateur.

Conservez le fichier dans un dossier chiffré ou un espace de sauvegarde privé avec accès réservé. Le classeur contient des données personnelles. Vérifiez que le fichier s’ouvre et contrôlez les compteurs de la feuille **Résumé** avant de considérer la copie comme effectuée.

## Périmètre et limites

Le classeur conserve les identifiants et clés étrangères, mais sert avant tout à consulter et exporter les données métier. Les mots de passe, signatures, fichiers, liens privés, journaux techniques et notifications du site public sont exclus. Les pièces jointes ne sont pas restaurables depuis leurs métadonnées. Les dates et heures sont présentées en texte ; les montants sont numériques. Les identifiants, entiers de grande taille et valeurs JSON restent en texte.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a34556b33cf6c476f258002000497df1ce65c775facc4461cbb12c281399b9b4 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:02ea2358de90c4dd8d5a455d7d57dd61c187038e52866795f65bb9a1a5c4cbcc -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9d1983612e89f7ed832a08b7717bef3e5f46ce15e4750dfeca51a960e253b02d -->

Une table manquante ou protégée empêche un classeur annoncé comme complet. Le message indique les tables concernées ; vous pouvez toujours exporter individuellement les tables autorisées. L’export refuse les fichiers au-delà de 4 Mio, les classeurs dépassant 75 000 lignes de données ou le budget de traitement, et les cellules dépassant 32 767 caractères. Il n’envoie pas de fichier tronqué.

## Autoriser l’export des tables protégées

La connexion à l’application et la connexion Supabase Authentication sont deux comptes distincts. Dans **Supabase → Authentication → Users**, choisissez un utilisateur dont l’e-mail est confirmé. Son `app_metadata.agency` doit correspondre exactement à l’agence du compte administrateur dans l’application. Si cette métadonnée manque, elle doit être configurée par l’administrateur Supabase avant l’installation ; le script s’arrête sans modifier de permissions si elle ne correspond pas.

Dans **SQL Editor → New query**, collez `prisma/migrations-sql/backup_supabase_auth.sql`. Remplacez `REMPLACER_UUID_SUPABASE_AUTH` par l’UUID de cet utilisateur et `REMPLACER_EMAIL_ADMIN_APPLICATION` par l’adresse de l’administrateur de l’application, puis exécutez le script. Le script ne demande aucun mot de passe. Il vérifie les permissions existantes et préserve les politiques déjà en place. S’il affiche une erreur, relevez le message avant de changer les droits.

Dans les variables serveur du déploiement, configurez `SUPABASE_URL`, `SUPABASE_ANON_KEY` (clé publique anon ou publishable) et `BACKUP_SUPABASE_UID` (le même UUID). La clé `service_role` ne doit pas servir à cet export. Déployez ensuite la version de l’application qui contient la correction.

Pour une sauvegarde complète, connectez-vous à l’application avec le compte administrateur lié. Dans **Paramètres → Sauvegardes**, saisissez l’e-mail et le mot de passe du compte Supabase Authentication choisi, puis téléchargez le classeur. Le mot de passe n’est pas enregistré par cette fonctionnalité et doit être ressaisi à chaque export ; Supabase peut enregistrer l’événement de connexion dans les données de son service Auth. Les exports ciblés sans table protégée fonctionnent sans ce second compte.

Les tables d’assurances et de sinistres sont limitées à l’agence de l’administrateur. Les tables communes sans colonne d’agence couvrent les données communes de l’application. Les nombres du classeur sont ceux accessibles dans ce périmètre ; ils ne prouvent pas qu’aucune donnée n’existe dans une autre agence. Le compte Supabase et la configuration réelle n’ont pas été testés dans cet environnement.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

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
