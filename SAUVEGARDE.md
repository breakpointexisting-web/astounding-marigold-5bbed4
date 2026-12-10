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

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ed89d1263bad53ebba63c5dda80fbc9e289860058c3edfe94ade5bf924671d07 -->

1. Dans **Authentication → Auth Hooks**, vérifiez si un **Custom Access Token Hook** est déjà actif. Si oui, arrêtez-vous : ne le remplacez pas. Il faudra intégrer le traitement au hook existant et tester ses autres utilisateurs.
2. Utilisez le compte Supabase Auth confirmé, dédié à la sauvegarde, avec le même e-mail que l’admin actif dans l’application. Laissez son agence Supabase vide. Ne connectez pas ce compte avant l’activation du hook. Les jetons émis précédemment gardent leurs droits jusqu’à leur expiration ; si le compte a déjà servi, révoquez ses sessions et attendez l’expiration des jetons avant de le réutiliser.
3. Dans **SQL Editor → New query**, collez la nouvelle version de `prisma/migrations-sql/backup_supabase_auth.sql`. Remplacez seulement `REMPLACER_UUID_SUPABASE_AUTH` et `REMPLACER_EMAIL_ADMIN_APPLICATION`. Exécutez le script une fois. Il crée un rôle sans connexion, sans droit d’écriture sur les tables métier, et un hook privé. Le rôle est attribué au serveur PostgreSQL (`postgres`), pas à la passerelle de la Data API. Si votre serveur utilise un autre rôle, vérifiez sa configuration avant le déploiement. Le script est transactionnel : en cas d’erreur arrêtez-vous et relevez le message.
4. Dans **Authentication → Auth Hooks**, activez le **Custom Access Token Hook** de type PostgreSQL : schéma `atlas_backup_auth`, fonction `issue_token`. Gardez ce schéma privé. Le hook change le rôle dans les nouveaux jetons de ce seul UID ; les autres comptes conservent leurs revendications. Le désactiver restituerait les droits ordinaires aux prochains jetons : suspendez d’abord le compte de sauvegarde si vous devez le désactiver. Un changement d’agence ou d’admin nécessite une nouvelle vérification de la liaison.
5. Dans les variables serveur du déploiement, configurez `SUPABASE_URL`, `SUPABASE_ANON_KEY` (clé publique anon ou publishable) et `BACKUP_SUPABASE_UID` (le même UUID). La clé `service_role` ne doit pas servir à cet export. Déployez ensuite la version de l’application qui contient la correction.

<!-- /coderabbit-ai-generated:v1 -->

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
