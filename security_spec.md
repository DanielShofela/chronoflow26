# CHRONOFLOW V2 — Spécification de Sécurité Firestore (Phase Admin incluse)

## 1. Invariants de données
1. **Isolation stricte des données privées** : Aucun utilisateur, ADMIN ou SUPER_ADMIN ne peut lire ou modifier `users/{userId}/activities`, `dailyRecords`, `goals`, `settings` ou `migrations` d'un autre utilisateur.
2. **Rôles vérifiés côté serveur** : Les rôles (`SUPER_ADMIN`, `ADMIN`, `USER`) et permissions sont lus dans `adminRoles/{uid}` par les règles Firestore, jamais via un champ modifiable par l'utilisateur.
3. **Bootstrap unique du premier Super Admin** : Seul le propriétaire désigné (`digitalsoutien@gmail.com` avec e-mail vérifié) peut initialiser le premier `SUPER_ADMIN` lorsque `superAdminCount == 0`.
4. **Protection atomique du dernier Super Admin** : Toute rétrogradation, suspension ou suppression d'un `SUPER_ADMIN` exige `superAdminCount > 1` et met à jour le compteur atomiquement via `getAfter()`.
5. **Suspension serveur** : Tout utilisateur ayant `userDirectory/{uid}.status == 'suspended'` est bloqué en écriture sur ses collections personnelles.
6. **Journal d'audit immuable** : `adminAuditLogs` autorise uniquement `create` (par un admin actif) et interdit `update` et `delete`.

## 2. Vecteurs d'attaque bloqués (PERMISSION_DENIED)
- Auto-élévation d'un `USER` vers `ADMIN` ou `SUPER_ADMIN` dans `adminRoles` ou `userDirectory`.
- Modification par un `USER` de son propre champ `status` (`suspended` -> `active`).
- Lecture par un `ADMIN` ou `SUPER_ADMIN` de `/users/{otherUid}/activities/...` ou `dailyRecords/...`.
- Suppression ou rétrogradation du dernier `SUPER_ADMIN` (`superAdminCount == 1`).
- Modification ou suppression d'une entrée dans `adminAuditLogs`.
- Écriture par un utilisateur suspendu dans `users/{uid}/activities/...`.
