# Bot Lorcanion

Toutes les 30 minutes environ, le bot :

- annonce les nouvelles vidéos des chaînes YouTube suivies ;
- annonce les nouveaux tournois du Play Hub dans ton rayon, plus tous les DLC et CCQ ;
- crée les événements Discord, les met à jour et les annule si besoin ;
- tient à jour un agenda `donnees/lorcana.ics` auquel chacun peut s'abonner.

Il tourne gratuitement sur GitHub Actions. Rien à installer sur ton hébergement.

## Installation (depuis un ordinateur de préférence)

### 1. Créer le bot Discord

1. Va sur https://discord.com/developers/applications puis **New Application**.
2. Onglet **Bot** : **Reset Token**, puis copie le token. Ne le partage avec personne.
3. Onglet **General Information** : copie l'**Application ID**.
4. Ouvre ce lien en remplaçant `APPLICATION_ID`, puis choisis ton serveur :

   `https://discord.com/oauth2/authorize?client_id=APPLICATION_ID&scope=bot&permissions=17592186063872`

   Permissions demandées : voir les salons, envoyer des messages, intégrer des liens, créer des événements.
5. Si un salon est privé, ajoute le bot à ce salon.

### 2. Créer la clé YouTube

1. Va sur https://console.cloud.google.com et crée un projet.
2. **API et services > Bibliothèque** : active **YouTube Data API v3**.
3. **Identifiants > Créer des identifiants > Clé API**, puis limite la clé à YouTube Data API v3.

Quinze chaînes toutes les 30 minutes consomment environ 720 unités par jour, sur 10 000 gratuites.

### 3. Mettre le code sur GitHub

1. Crée un dépôt **public** (Actions y est gratuit sans limite de minutes, et l'agenda devient accessible).
   Tes clés n'y figurent pas, mais la config, donc la zone de recherche, y sera visible.
2. **Add file > Upload files** : dépose tout le contenu du dossier.
3. Vérifie que `.github/workflows/bot.yml` est bien là. Ce dossier est caché sur Mac (Cmd + Maj + point).
   S'il manque : **Add file > Create new file**, nomme-le `.github/workflows/bot.yml` et colle son contenu.

### 4. Ajouter les secrets

**Settings > Secrets and variables > Actions > New repository secret** :

| Nom | Valeur |
|---|---|
| `DISCORD_TOKEN` | le token du bot |
| `YOUTUBE_API_KEY` | la clé YouTube |

### 5. Remplir `config.mjs`

Ville, rayon, chaînes, identifiants du serveur et des salons. Pour copier les identifiants :
**Paramètres Discord > Avancés > Mode développeur**, puis clic droit sur le serveur ou le salon.

Pour les mentions de rôle, le rôle doit autoriser « tout le monde à mentionner ce rôle ».

### 6. Tester, puis lancer

1. Onglet **Actions > Bot Lorcanion > Run workflow**, case « Mode essai » cochée : la liste des tournois
   s'affiche dans le journal, rien ne part sur Discord.
2. Relance avec la case décochée : le bot poste un récapitulatif et crée les premiers événements.

Ensuite, tout est automatique. Les vidéos déjà en ligne au démarrage ne sont pas annoncées.

Entre l'envoi du code et l'étape 5, des passages automatiques peuvent échouer : c'est normal.

## S'abonner à l'agenda

Dans Google Agenda (« À partir de l'URL ») ou sur iPhone (« Ajouter un calendrier avec abonnement ») :

`https://raw.githubusercontent.com/TON_PSEUDO/bot-lorcanion/main/donnees/lorcana.ics`

## Bon à savoir

- **DLC** : le Play Hub n'a pas de catégorie DLC, ils sont donc reconnus à leur nom. Les à-côtés d'un DLC
  (drafts, side events) sont ignorés, sauf s'ils sont dans ton rayon.
- **`tournoisManuels`** contient les DLC annoncés officiellement mais pas encore sur le Play Hub.
  Ajoute une ligne quand un nouveau est annoncé. Si une date y change, corrige-la aussi.
- **Plafond Discord** : 100 événements par serveur. Les tournois locaux y entrent 30 jours avant (réglable).
- **Play Hub** : son API n'est pas documentée. Si elle change, le bot s'arrête en erreur et GitHub t'envoie un e-mail.
- **Horaires** : GitHub peut avoir un peu de retard, et coupe les tâches planifiées d'un dépôt public après
  60 jours sans activité. Le bot enregistre ses données régulièrement, ce qui évite normalement la coupure.
- **Repartir de zéro** : remplace le contenu de `donnees/etat.json` par `{}`. Supprime d'abord les événements
  Discord du bot, sinon ils seront en double.

## Développement

`npm test` lance les tests, `npm run essai` fait un passage à blanc. Aucune dépendance, Node 22 ou plus.
