# Date de départ de la « Nouvelle réservation » — pré-remplissage à l'heure du Maroc

Objet : quand un agent ouvre **Réservations → Nouvelle réservation**, le champ
*Date de départ* est pré-rempli sur **aujourd'hui** et *Date de retour* sur
**demain**, à l'heure d'ouverture de l'agence — en respectant l'heure **légale
marocaine**, pas celle d'UTC ni celle du téléphone.

Périmètre volontairement étroite : cette fonctionnalité **ne touche ni la durée
locative, ni le tarif dégressif, ni la TVA, ni la caution, ni la
disponibilité**. Elle ne change que la valeur *initiale* de deux champs.

---

## 1. Où est la règle

| Fichier | Rôle |
| --- | --- |
| `src/lib/date-maroc.ts` | **Source unique** de la « date du jour » : fuseau IANA `Africa/Casablanca`, `jourCivilMaroc`, `dateDuJourMaroc`, `champDateHeureMaroc`, `instantEnMaroc`, `heureDejaPasseAuMaroc`, `diagnosticFuseauMaroc`. |
| `src/lib/reservation-dates.ts` | Politique du champ : heure par défaut, +1 jour, création seulement, avertissement non bloquant. |
| `src/components/views/reservations-view.tsx` | `ReservationFormDialog` : consomme `champsDatesReservation(reservation)`, affiche l'avertissement. |
| `src/lib/sinistres/delais.ts` | Consomme **les mêmes** primitives (ré-exportées) : délais assureur et dates du formulaire ne peuvent plus diverger. |
| `scripts/verifier-fuseau-casablanca.ts` · `bun run check:fuseau` | Contrôle du fuseau dans n'importe quel environnement (local, CI, Vercel). |
| `GET /api/diagnostics/fuseau` | Le même relevé, fait sur l'instance **déployée** (session requise). |
| `tests/reservation-dates.test.ts` | Verrouille les règles (48 cas). |

## 2. Les règles, écrites noir sur blanc

1. **Fuseau** : `Africa/Casablanca`, passé à `Intl`. **Aucun décalage codé en
   dur** — ni `UTC+1`, ni `UTC+0`, ni `getTimezoneOffset()` détourné. Le Maroc
   vit à UTC+1 toute l'année et repasse à **UTC+0 pendant le ramadan**
   (relevé IANA : du 15 février 2026 02 h — on recule d'une heure — au 22 mars
   2026 03 h — on la reprend ; même mécanique du 7 février au 14 mars 2027, et
   à partir du 23 janvier 2028). Un `+1` figé décalerait d'un jour chaque
   proposition de date pendant toute cette fenêtre.
2. **Départ = aujourd'hui, retour = aujourd'hui + 1 jour**, même heure aux deux
   bouts → exactement 24 h, donc **1 jour** de location, quel que soit le
   palier tarifaire configuré ailleurs.
3. **Heure par défaut : 12 h 00** — constante `HEURE_DEPART_PAR_DEFAUT`,
   **valeur à confirmer avec le client** (elle s'aligne le moment venu sur
   l'horaire d'ouverture réel de l'agence, par ex. 09 h 00). Un seul endroit à
   modifier.
4. **Création uniquement** : `champsDatesReservation(reservation)` ne propose
   des dates que si `reservation` est absente. En modification, les dates
   enregistrées sont rendues à l'identique (`datesReservationExistante`), sans
   normalisation nouvelle.
5. **Champ resté modifiable** : la valeur est posée une seule fois à l'ouverture
   du dialog (`useState` paresseux, aucun `useEffect` de recalage, pas de
   `min`/`max`). Ce que saisit l'agent n'est jamais réécrit, même si la nuit
   passe pendant la saisie.
6. **Heure passée = avertissement, jamais blocage** : un bandeau discret sous le
   champ (« il est 23:30 au Maroc »), avec `role="status"`. L'envoi reste libre,
   y compris pour une date antérieure.
7. **Montants intacts** : la formule de durée (`Math.max(1, Math.ceil((fin −
   début) / 24 h))`), le tarif dégressif, la TVA 20 %, la caution et le contrôle
   de chevauchement n'ont pas bougé d'un caractère — vérifier avec
   `git diff` sur `src/app/api/reservations/**`.

## 3. Vérifications faites (et comment les refaire)

| Contrôle demandé | Résultat |
| --- | --- |
| 10 h 00 au Maroc → jour proposé = le jour même | ✔ `tests/reservation-dates.test.ts` (instant `2026-10-10T09:00:00Z` → `2026-10-10T12:00`) |
| 23 h 30 au Maroc → jour même | ✔ `2026-10-10T22:30:00Z` → `2026-10-10T12:00` |
| **00 h 30 au Maroc → jour suivant** (le piège : en UTC il est encore 23 h 30 la veille) | ✔ `2026-10-10T23:30:00Z` → `2026-10-11T12:00` |
| 00 h 00 pile, 23 h 59, fin de mois, passage d'année, 29 février 2028 | ✔ tous alignés sur le jour civil marocain |
| Fuseau de l'appareil ignoré (UTC, Tokyo, Los Angeles, Paris, São Paulo) | ✔ même résultat dans les cinq fuseaux |
| Avant / le jour même / après le **20 septembre 2026** | ✔ aucun changement de comportement : **aucune transition** de fuseau ne tombe ce jour-là (les bascules marocaines sont liées au ramadan, février–mars). L'écart UTC reste +1 h des deux côtés. |
| Durée et montants identiques pour les mêmes dates, avant/après | ✔ la valeur envoyée garde le format exact `AAAA-MM-JJTHH:mm` déjà utilisé ; la formule de durée n'est pas touchée ; `joursLoues(départ, retour) === 1` dans la convention du serveur **comme** dans celle du navigateur |
| Calculs du module Sinistres toujours justes après refactorisation | ✔ `tests/sinistres-delais.test.ts` : 23/23 |
| 375 px et 414 px, portrait | Voir §4 — la grille des dates est déjà `grid-cols-1` en mobile ; aucun conteneur, aucune largeur, aucun ordre modifié. |
| Desktop | Aucun changement de grille ni de style ; voir §4 pour la seule ligne de texte ajoutée. |

Rejouer localement :

```bash
bun install            # une fois
npx vitest run tests/reservation-dates.test.ts tests/sinistres-delais.test.ts
bun run check:fuseau   # relevé du fuseau sur la machine courante
```

### Vérifier l'environnement Vercel (Node + Intl)

Le pré-remplissage étant calculé **dans le navigateur**, la date proposée ne
dépend pas du runtime Vercel. Le contrôle demandé porte donc sur le risque
voisin : un runtime Node « small-icu » ne connaît que `UTC`/`GMT` et **ignore
silencieusement** l'option `timeZone`. Deux moyens, au choix :

```bash
# 1) dans le pipeline de build (le script sort en code 1 si Intl ne connaît pas la zone)
bun run check:fuseau

# 2) sur l'instance déployée, avec une session
curl -s -H "Authorization: Bearer <jeton>" "https://<domaine>/api/diagnostics/fuseau"
```

Ce qu'il faut lire : `intlSupporte: true`, `decalageHeures: 1` (ou `0` pendant
le ramadan), et `dateMaroc`/`heureMaroc` **identiques à l'heure légale marocaine**
affichée par une source publique (horloge d'agence, indicateur officiel du
ministère de l'Industrie et du Commerce, `time.is/Casablanca`). ⚠️ Ce relevé
humain n'a **pas** pu être fait depuis le sandbox de développement (aucun accès
réseau aux sites d'horloge) : à faire une fois, en production.

## 4. Rendu mobile et desktop

Le bloc concerné est la grille existante, inchangée :

```
grid grid-cols-1 gap-3 sm:grid-cols-2
```

* **375 px / 414 px (portrait)** : une colonne par champ, pleine largeur, comme
  avant. Sous *Date de départ*, une ligne d'aide en `text-xs` —
  soit « Pré-rempli sur aujourd'hui, heure du Maroc — modifiable. », soit le
  bandeau ambre d'heure passée. Les deux occupent **le même emplacement** : la
  hauteur du bloc ne bouge pas quand l'agent change la date, donc aucun
  décalage du clavier ni des champs du bas.
* **Desktop (≥ 640 px)** : deux colonnes, mêmes classes ; la ligne d'aide se
  loge sous son champ, la colonne de droite étant alignée en haut de ligne
  (pas de `&nbsp;` ni d'espace réservé ajouté). Aucun `min`/`max`, aucun
  champ désactivé, aucun ordre de tabulation modifié.

À valider une fois sur un appareil réel (navigateur mobile Safari/Chrome) :
ouvrir le formulaire, vérifier la date du jour affichée, passer en arrièreplan
puis revenir après minuit et rouvrir le formulaire → la date proposée doit
suivre le nouveau jour civil.

## 5. Deux points ouverts, à trancher avec le client

1. **Heure par défaut** : 12 h 00 aujourd'hui. À remplacer par l'horaire
   d'ouverture réel si le client le précise (`HEURE_DEPART_PAR_DEFAUT`).
2. **Convention de l'heure saisie (préexistant, non modifié)** : le formulaire
   envoie la chaîne naïve `2026-10-10T12:00`, que l'API relit avec le fuseau
   du serveur — UTC sur Vercel. Une réservation « 12:00 » est donc stockée à
   12:00 UTC, soit **13:00 à Casablanca** à l'affichage, alors que le site
   public, lui, convertit en instant réel (`site-public/src/lib/journey.ts →
   buildISO`). Conséquence : un décalage d'une heure entre les deux sources de
   réservation, et une fenêtre de disponibilité légèrement décalée. Ce
   comportement est **antérieur** à cette tâche et toucherait la durée, les
   montants et la disponibilité : il n'a volontairement **pas** été modifié.
   À arbitrer séparément si l'agence veut que « 12:00 » signifie 12:00 au Maroc
   de bout en bout.
