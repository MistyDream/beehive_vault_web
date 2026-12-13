# Connexion, déconnexion et expiration de session

**Proposition Web #25 avant implémentation.** [Essayer les écrans en français](wireframes/session.html) · [Rejouer les parcours](#rejouer-les-parcours)

Aujourd’hui, [l’API locale](https://github.com/MistyDream/beehive_vault_api/blob/22abf93a8bbe29df2b1dc99e5adc9316dbd9d41f/docs/api.md#foyers) retourne tous les foyers. Ce document décrit la cible du [contrat de session proposé](https://github.com/MistyDream/beehive_vault_api/blob/22abf93a8bbe29df2b1dc99e5adc9316dbd9d41f/docs/client-contracts.md#authentification-et-accès-aux-foyers) et de l’[ADR API-0011](https://github.com/MistyDream/beehive_vault_api/blob/22abf93a8bbe29df2b1dc99e5adc9316dbd9d41f/docs/adr/0011-household-access.md). La consultation de session précédera la résolution du [foyer actif](active-household.md). Aucun changement du client ou du serveur dans cette proposition.

## Décisions du propriétaire

- [Après reconnexion](#retour-sur-une-page-protégée), ouvrir la vue d’ensemble du foyer retrouvé. Sur un appareil partagé, personne ne reprend ainsi la section du précédent utilisateur.
- [Chaque onglet garde son foyer](#saisies-et-autres-onglets) pour préserver les saisies en cours. Ce choix pourra être réévalué selon les usages observés.
- [Après une déconnexion sans réponse suivie d’un rechargement](#rechargement-après-une-déconnexion-sans-réponse), proposer de fermer explicitement la session encore active. La personne peut ainsi terminer la déconnexion sans ressaisir ses identifiants.

## Premier accès et connexion

Chaque personne reçoit ses propres identifiants locaux de l’administrateur, y compris dans un foyer partagé. L’administrateur crée les comptes et réinitialise les mots de passe par commande. Le propriétaire valide les rattachements manuels, l’administrateur les applique localement. Le premier visiteur n’hérite de rien. Les personnes rattachées à un même foyer ont les mêmes droits sur les données communes. Aucun fournisseur externe, inscription, récupération en ligne, rôle ou invitation.

1. **Ouverture ou retour sur une page protégée.** Dès le premier rendu, afficher uniquement la marque et « Vérification de la session… ». Aucun menu, titre privé, donnée en cache ou formulaire métier. Si une déconnexion reste à confirmer, suivre la [reprise de la déconnexion](#rechargement-après-une-déconnexion-sans-réponse) avant toute liste. Sinon, `GET /api/session` donne `200` → charger les foyers. `401 authentication_required` sans session connue → « Connexion » vierge. Une panne garde la page neutre et propose « Réessayer » sur cette lecture.
2. **Connexion.** « Identifiant » (`login`, texte, sans contrainte de courriel) et « Mot de passe » (`password`, masqué) sont obligatoires. Autoriser collage et gestionnaires de mots de passe dans le produit. « Se souvenir de moi » (`rememberMe`, booléen facultatif) est décoché par défaut. Expliquer le risque sur un appareil partagé. Ne jamais mémoriser le mot de passe dans le client.
3. **Envoi.** « Se connecter » soumet ces seuls champs en JSON à `POST /api/session`. Annoncer « Connexion… », interdire le double envoi. Un `201` révoque la session présentée et installe une nouvelle session. Effacer le formulaire, avertir les autres onglets et utiliser directement la réponse pour charger les foyers. Aucun second `GET /api/session` sur ce chemin.
4. **Réponse perdue.** « Connexion à vérifier » → « Réessayer » consulte la session avant toute nouvelle saisie. Si `200`, appliquer la même destination qu’après une connexion réussie. Si `401`, reprendre au formulaire vierge. Aucune répétition automatique du `POST`.

### Ce que reçoit le navigateur

Le [proxy Nuxt](adr/0001-nuxt-server-api-proxy.md) relaie chaque chemin HTTPS de même origine `/api/` vers `/v1/` côté privé, en conservant méthode, paramètres, corps, statut, type de contenu et Problem Details, sans redirection HTML.

- `200` en consultation et `201` à la connexion ont la même représentation. `user.id` est l’UUID stable de la personne, `contextId` l’UUID public renouvelé à chaque connexion et `expiresAt` l’échéance UTC. Aucun nom d’utilisateur à déduire ou à afficher.
- Le secret reste dans le cookie opaque `__Host-vault` émis par Rust (`Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, sans `Domain`). Nuxt relaie uniquement ce cookie dans les deux sens. Aucun secret, identifiant de connexion ou contenu financier dans les journaux, les URL de connexion ou le stockage local.
- Transmettre `contextId` depuis la mémoire dans `X-Session-Context` pour **toutes** les routes métier, liste et création comprises, et pour `DELETE /api/session`. Ni `GET` ni `POST` de session ne le requièrent. Le contexte seul ne donne aucun droit. Nuxt relaie cet en-tête et, pour tout `POST`, `PATCH` ou `DELETE`, l’`Origin` inchangée. Rust vérifie l’origine exacte, puis la session, le contexte et le rattachement requis avant de traiter la demande.
- Conserver `Cache-Control: no-store` sur les échanges privés, erreurs incluses, et `WWW-Authenticate: Session realm="vault"` sur les `401`. Isoler les rendus serveur. Aucun état privé partagé entre requêtes.
- Durées d’essai déjà retenues, configurables séparément par le serveur. Sans mémorisation, 8 heures et cookie de session sans `Max-Age` ni `Expires`. Avec mémorisation, 7 jours et cookie persistant (`Max-Age=604800` initialement). Après réouverture, toujours consulter la session. Le client ne promet aucune durée fixe. L’activité et les lectures ne repoussent jamais `expiresAt`.

## Résoudre le foyer et la destination

« Chargement des foyers… » reste neutre jusqu’à la réponse de `GET /api/households`. Rust limite le tableau non paginé aux rattachements courants. Garder son ordre par nom sans distinction de casse, puis `createdAt` et `id`. Mémoriser à chaque activation le dernier UUID de foyer **par `user.id`**. Ignorer l’ancien choix sans identité (`bh-active-household-id`). Après une liste valide, oublier tout choix de cette personne absent de la réponse, même si la liste est vide.

- **`200 []` seulement** → « Créer votre premier foyer », sans navigation principale ni annulation. Aucun indice sur les foyers non accessibles. Garder « Se déconnecter » disponible. Suivre le [formulaire de création](active-household.md#création-dun-foyer) pour le nom, la devise et le fuseau.
- **Une entrée** → activation automatique. **Plusieurs** → restaurer le choix de cette identité si présent, sinon oublier la préférence invalide et afficher « Choisir un foyer ». Nom, devise, fuseau et action nommée par entrée. « Créer un foyer » ouvre la création supplémentaire annulable. L’annulation revient à la sélection.
- **Création initiale ou supplémentaire** → `POST /api/households`, rattachement automatique du créateur par le serveur. Sur `201`, activer et mémoriser le foyer créé une seule fois puis proposer le [premier compte](accounts.md). La sélection explicite ou un changement de foyer ouvre toujours sa [vue d’ensemble](overview.md).
- **Panne ou réponse inexploitable** → « Foyers indisponibles ». « Réessayer » recharge la liste avec le contexte courant. Préserver la préférence pour cette vérification. Ni création ni liste en cache. Proposer aussi « Se déconnecter ».

### Retour sur une page protégée

Les [URL de page](adr/0003-active-household-context.md) restent localisées, sans UUID de foyer. Reconstruire les destinations avec `useLocalePath()`. Aucun paramètre de redirection libre.

- Avec une session valide et une activation automatique, une entrée directe sur une section connue (`/accounts` ou `/transactions`) ouvre cette section après résolution. Ne pas reprendre de filtre privé. Un retour interne sur un détail exige les mêmes `user.id`, `contextId` et foyer vérifiés en mémoire, puis une nouvelle lecture autorisée. Sans cette continuité, abandonner le détail, ses paramètres et toute action en cours pour ouvrir la vue d’ensemble.
- Si une reconnexion est nécessaire, remplacer la page protégée par la connexion et abandonner la destination demandée. Après `201`, ouvrir systématiquement la vue d’ensemble du foyer retrouvé ou sélectionné, même pour la même personne et le même foyer. Si aucun foyer ne peut être activé automatiquement, respecter d’abord la sélection ou la création décrite ci-dessus. La création conduit toujours au premier compte. Ne jamais rouvrir automatiquement un formulaire de saisie interrompu ni renvoyer une écriture.
- Remplacer les étapes transitoires dans l’historique. « Précédent » et « Suivant » ne valent jamais autorisation. Masquer le rendu privé avant mise en cache de navigation (`pagehide`), conserver un écran neutre à la restauration (`pageshow`, y compris depuis le cache aller-retour), revérifier session et liste avant rendu. Une ancienne entrée d’un contexte quitté ne rétablit ni page privée ni saisie. Après déconnexion, rester à la connexion si le serveur confirme l’absence de session.

## Interruptions et reprises

Appliquer les [règles transversales](cross-cutting-rules.md) tant que le contexte reste valide. Pour `application/problem+json`, router par `type` canonique (préfixe `urn:beehive-vault:problem:`) ou `code`. Le statut seul, `title` et `detail` ne choisissent jamais l’action ou le texte.

- **`401 invalid_credentials`** (`invalid-credentials`, connexion). « Identifiant ou mot de passe incorrect. Réessayez. » Même réponse pour un identifiant inconnu. Garder identifiant et case, effacer le mot de passe, lui rendre le focus. Aucun accès créé.
- **`401 authentication_required`** (`authentication-required`, consultation ou opération protégée). Après une session connue, retirer immédiatement le contexte et afficher « Votre session a pris fin. Les saisies non enregistrées ont été effacées. Reconnectez-vous. » avec la connexion vierge. Le code ne distingue pas absence, révocation et expiration. Lorsque l’échéance connue est atteinte (`now >= expiresAt`), masquer dès cet instant, même pendant une saisie, et préciser « Votre session a expiré. » Une réinitialisation administrative révoque toutes les sessions de la personne, même mémorisées, sans changer ses rattachements.
- **`403 untrusted_origin`** (`untrusted-origin`, mutation). « Connexion refusée », « Déconnexion refusée » ou « Enregistrement refusé » puis « Vérifiez l’adresse du site avant de réessayer. » Aucun effet ni nouvel essai automatique. Vider le mot de passe, garder une saisie métier seulement dans le contexte encore valide. Pour la déconnexion, rester masqué.
- **`409 session_changed`** (`session-changed`, contexte absent ou différent). Bloquer immédiatement l’ancien onglet, tout retirer puis « La session a changé » → « Vérifier la session » relance `GET /api/session`. Résoudre de nouveau la liste si `200`, même si la personne est la même. Ne jamais adapter une écriture ou un `DELETE` ancien au nouveau contexte.
- **`404 household_not_found`** (`household-not-found`, foyer actif). « Foyer indisponible » → « Voir mes foyers ». Même écran pour un foyer absent, interdit ou retiré. Retirer ses données, oublier son UUID et recharger la liste **avec la même session**. S’il reste un seul foyer, ouvrir sa vue d’ensemble. En revanche `404 account_not_found` ou `422 validation_error` avec `invalid_account` restent des erreurs du parcours métier, sans perte du foyer.

### Saisies et autres onglets

Quitter un contexte efface les vues, le titre privé, les notifications, les dialogues, les caches, les listes, les filtres et les saisies, y compris fichier, aperçu, choix et confirmation [CSV](csv-import.md). Démonter le contenu privé, y compris pour les technologies d’assistance. Annuler les requêtes ou ignorer tout résultat tardif, succès **et** erreurs du contexte abandonné. Une perte de réponse ne garantit pas l’annulation d’une écriture déjà validée. Après reconnexion, vérifier les opérations dans le bon foyer avant toute nouvelle saisie. Aucun brouillon, même pour la même identité.

- Un deuxième onglet consulte la session partagée puis sa liste. Le dernier choix mémorisé pour cette identité sert à l’ouverture d’un onglet sans foyer actif. Un changement de foyer ne s’applique qu’à l’onglet qui le demande. Au réveil, chaque autre onglet vérifie son propre foyer dans la liste sans lui substituer la préférence. Si le foyer a disparu, effacer la saisie et reprendre comme pour `household_not_found`.
- À la connexion ou à la sortie, diffuser un signal sans données privées aux autres onglets de la même origine. À sa réception, masquer immédiatement. Au réveil d’un onglet masqué, contrôler la session et la liste avant de réafficher. Pendant cette vérification, garder une saisie suspendue uniquement en mémoire et ne la rendre que si identité, contexte et foyer sont inchangés et toujours autorisés. En cas de panne, rester neutre et proposer « Réessayer ».
- Un onglet suspendu peut manquer le signal. L’ancienne valeur de `X-Session-Context` protège alors la prochaine demande. Même si Alice et Bob partagent Home, toute nouvelle session impose de repartir de données fraîches. Aucun transfert de saisie d’Alice à Bob.

### Déconnexion volontaire

1. Sur ordinateur, ouvrir le menu du foyer en bas de la barre latérale. Sur mobile, ouvrir « Plus ». Avant tout foyer actif, proposer « Se déconnecter » directement sous les actions. Prévenir que les saisies non enregistrées de cette session seront effacées dans tous les onglets.
2. Dès « Se déconnecter », retirer les données et prévenir les autres onglets **avant** d’attendre `DELETE /api/session`. La proposition prévoit un indicateur partagé de déconnexion en attente, sans identité ni secret, qui subsiste au rechargement. Garder le contexte nécessaire à la demande uniquement en mémoire et bloquer la reprise pendant « Déconnexion… ». Les autres onglets restent neutres jusqu’au résultat.
3. `204` sans corps, même pour une session déjà absente, expirée ou révoquée → cookie effacé avec les mêmes attributs et `Max-Age=0`. Retirer l’indicateur, oublier la préférence de la personne et le contexte, prévenir les onglets, remplacer la page par « Connexion » vierge et annoncer « Vous êtes déconnecté de cet appareil. » Les autres sessions restent utilisables.
4. Sans réponse, afficher « Déconnexion à confirmer. Votre session est peut-être encore active. Réessayez avant de quitter cet appareil. » Les onglets restent masqués. Tant que le contexte d’origine est en mémoire, « Réessayer » répète uniquement ce `DELETE` avec ce contexte. Appliquer les règles `403` et `409` ci-dessus. Ne jamais annoncer une révocation sur la seule foi d’un échec réseau.

### Rechargement après une déconnexion sans réponse

Tant que l’indicateur est présent, afficher « Vérification de la session… » et consulter `GET /api/session` sans charger les foyers. Après rechargement, rien ne garantit que la session actuelle est celle qui devait être fermée.

- **`200`** → focus sur « Une session est encore active ». Seule action proposée, « Fermer la session actuelle ». Attendre cette confirmation avant tout nouveau `DELETE /api/session`, avec le `contextId` de la consultation dans `X-Session-Context`. Reprendre ensuite les états de déconnexion ci-dessus.
- **`401 authentication_required`** → retirer l’indicateur et revenir à la connexion vierge sans envoyer de `DELETE`.
- **Consultation indisponible** → rester masqué, conserver l’indicateur et proposer « Réessayer » sur la seule consultation.

Si une nouvelle connexion dans un autre onglet ou un `409 session_changed` signale un remplacement, abandonner la demande et retirer l’indicateur. Reprendre la vérification de session sans appliquer la fermeture à la nouvelle session.

## Clavier et présentation

Suivre la [direction visuelle](visual-direction.md) en clair et sombre. Une colonne centrée, largeur limitée sur ordinateur, marges réduites sur mobile. Garder les libellés visibles, le retour à la ligne, le défilement vertical, les cibles de 44 × 44 px au minimum et un contour de focus contrasté. Aucun mouvement requis. La marque seule accompagne les attentes neutres.

- « Aller au contenu » précède les contrôles. À chaque changement d’écran, focus sur le titre unique (`tabindex="-1"`), avec le message de contexte associé. Annoncer poliment les attentes, sans déplacer le focus entre deux lectures rapides dans le produit. Une erreur bloquante reste visible. Aucun retour de focus dans une couche privée supprimée.
- Connexion → Identifiant → Mot de passe → Se souvenir de moi → Se connecter. Entrée soumet, Espace coche. Champ vide → « Saisissez votre identifiant. » ou « Saisissez votre mot de passe. » sous le champ associé, focus au premier champ en erreur. Si les deux manquent, focus au résumé puis liens dans l’ordre des champs. Annoncer le refus global.
- Sélection → un bouton par foyer dans l’ordre de la liste → Créer un foyer → Se déconnecter. Création → Nom du foyer → Devise principale → Fuseau horaire → Créer le foyer → Annuler si création supplémentaire → Se déconnecter. Erreur de liste → Réessayer → Se déconnecter. Interruption → action de reprise indiquée.
- Depuis la vue d’ensemble, activer « Transactions » dans la navigation. Seul l’en-tête de [Transactions](transactions.md#création-et-modification) propose « Ajouter une transaction ». Dans l’extrait du formulaire, tabuler de « Libellé » à « Annuler ». L’annulation ramène au titre « Transactions » du même foyer.
- Après les actions de la page illustrée, le déclencheur du foyer ou « Plus » donne accès à « Se déconnecter ». Dans cet extrait du menu, focus sur cette action à l’ouverture. Échap ferme et restitue le focus au déclencheur. Après validation, focus au titre neutre puis à « Connexion » ou au titre de l’erreur. Maj + Tab suit l’ordre inverse.

## Rejouer les parcours

[Ouvrir la maquette](wireframes/session.html) localement avec ses fichiers CSS et JavaScript. Les commandes de la maquette simulent les réponses et événements. Elles ne font pas partie du produit. Aucun appel réseau, compte réel ou stockage. Utiliser uniquement le mot de passe fictif `demo`.

Repartir de « Premier accès » pour chaque essai indépendant. Dans la barre de maquette, choisir un scénario puis « Appliquer ». Les attentes intermédiaires sont accélérées.

1. **Premier accès.** Vérifier l’attente neutre puis la connexion. Soumettre à vide, suivre les liens d’erreur. Essayer `unknown`, puis `alice` avec un mauvais mot de passe. Même refus, mot de passe effacé. Corriger avec `demo`. Home s’ouvre directement.
2. **Retour avec une session toujours valide.** « Retour sur Transactions » retrouve la page d’Alice dans Home après les deux lectures. « Reprise avec préférence » retrouve Cabin pour Bob. Avec `bob` depuis la connexion, cocher « Se souvenir de moi ». Sans préférence valide, choisir Garden après Cabin dans l’ordre de tabulation. Vérifier la vue d’ensemble de Garden. Avec `sam`, vérifier la création initiale puis la proposition du premier compte.
3. **Indisponibilité.** Essayer séparément les pannes de consultation, de connexion et de liste. Vérifier l’absence de création et de données privées. « Réessayer » relance la lecture appropriée. Tester aussi le refus d’origine, sans renvoi automatique.
4. **Expiration pendant une saisie.** Partir de « Retour sur Transactions », ouvrir « Ajouter une transaction », taper `Private draft` puis appliquer « Expiration ». Vérifier le message de perte et le formulaire vierge. Se reconnecter avec `alice`. Vérifier le titre « Vue d’ensemble » de Home et l’absence d’action d’ajout. Ouvrir « Transactions » puis « Ajouter une transaction ». Vérifier que le libellé est vide. Refaire avec `bob` à la reconnexion. Vérifier l’absence de Home et de la saisie d’Alice dans la sélection puis dans la vue d’ensemble de Garden.
5. **Deux foyers dans la même session.** Utiliser deux copies indépendantes de la maquette pour représenter les deux onglets de Bob déjà sur « Choisir un foyer » (préparer chaque écran avec `bob` avant tout choix). Dans le premier, ouvrir Cabin, choisir « Transactions » puis « Ajouter une transaction » et saisir un libellé. Dans le second, ouvrir Garden. Au retour dans le premier, si la session et les accès sont inchangés, Bob doit retrouver sa saisie dans Cabin. Garden devient la préférence pour une prochaine ouverture. La maquette illustre les deux écrans sans partager de préférence ni de session réelle.
6. **Changement de session ou perte d’accès.** Pendant la saisie d’Alice dans Home, appliquer « Session remplacée ». Reprendre avec la session de Bob. Aucune écriture ni déconnexion reportée sur Bob. Refaire avec « Accès au foyer perdu » et vérifier la reprise de la liste sans reconnexion.
7. **Sortie.** Depuis Home, ouvrir le menu du foyer ou « Plus », fermer avec Échap, contrôler le focus et rouvrir. Choisir « Se déconnecter ». Vérifier la disparition immédiate de Home puis la confirmation. Appliquer « Retour après déconnexion » et vérifier que la connexion reste vierge.
8. **Sortie sans réponse.** Appliquer « Déconnexion sans réponse ». « Réessayer » relance la déconnexion. Refaire en appliquant cette fois « Réouverture après une panne de déconnexion » avant de réessayer. Après la vérification, attendre sur « Une session est encore active ». Aucun foyer ni champ de connexion ne doit apparaître. Activer « Fermer la session actuelle » puis vérifier « Déconnexion… », la confirmation et la connexion vierge.
9. **Présentation.** Refaire en clair et sombre, sur ordinateur puis en aperçu mobile. Parcourir dans les deux sens au clavier. Vérifier la cible du focus à chaque transition, les libellés, les retours à la ligne à 320 px et le zoom à 200 %.

Les changements d’onglet et les retours d’historique sont des scènes simulées. Les contrôles réels du cache de navigation, des autres fenêtres, des appareils et des annonces assistées devront être repris sur le client implémenté.
