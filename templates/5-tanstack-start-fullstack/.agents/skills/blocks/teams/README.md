# Teams

Several people share data: companies, workspaces, clubs, families. The team owns the data, a member only reaches it.

- Everything a team owns has a `team_id` and no owner of its own. Then it stays when a person leaves.
- Every query asks for the team **and** the person. There is no "is this my team" question to forget.
- Put the team into the address (`/t/<id>/…`), not into the session. Two tabs can then show two teams.
- An invitation goes to an address, so connect mail first. Only an account that has confirmed this address can join. Without mail nobody can do that, so nobody can be invited. When `join` gives `null` and the address isn't confirmed, say that on the page.

## What is in it

| | |
| --- | --- |
| Brings along | [lists](../lists/README.md) |
| Used by | [public-api](../public-api/README.md) |
| Pages | none |
| Tables | `invitations`, `team_members`, `team_projects`, `teams` |
| To call from your code | `createProject`, `createTeam`, `exportProjects`, `heldRole`, `inTeam`, `invite`, `join`, `lock`, `onlyOwnedBy`, `projectsOf`, `renameProject`, `roleIn`, `teamsOf` |
| Adds itself to | `server/keep.ts`, `server/leaving.ts` |
| Tests | `src/features/teams/members.test.ts`, `src/features/teams/projects.test.ts`, `src/features/teams/race.test.ts`, `src/features/teams/store.test.ts` |

## Where it stops

- There are no pages. Here are the tables, the queries, invitations, members with their roles, and projects as the example of what a team owns.
- A team always has an owner: whoever would leave it without one gets `lastOwner`, also when they delete their account. `onlyOwnedBy` says which teams those are, for a sentence on the account page. A team that only this person is in goes with the account.
- `deleteTeam` deletes what points to the team in this database. A right or a subscription with the owner `team:<id>` is only a name, so end those in the same transaction first. [selling](../selling/README.md) sells to people and not to teams.
- `membersOf` gives everybody at once. For companies with a thousand people read it page by page, like `projectsOf`.
- There are two roles. More than two, or permissions that customers define themselves? Look at the `organization` plugin of Better Auth. Call it on the server and keep its addresses out of `authCalls`. Company logins (SAML, OIDC) are its `sso` plugin.
- Paying for places isn't here. Count the members against a right from [access](../access/README.md), with the owner `team:<id>`.

## Build on it

- **Something of yours that a team owns:** copy `projects.server.ts` and the table `team_projects`: `team_id`, an index that begins with it, `inTeam` in every `where`, and a `version`. Your form sends the version that it showed, and `renameProject` says `changed` to whoever comes second. For something new ask `heldRole` in the same transaction.
- **Handing over** is `setRole` for the other person, and then for yourself. Both in one transaction, when it is one button.
- **Another change of who is in it** belongs into `members.server.ts`: lock the team, ask for the role, change, and see that an owner is left. Lock it with `no key update`. A plain `update` lets whoever leaves and whoever adds something wait for each other.
- **What only owners may do** asks for the role in the same transaction, as `invite` does. For a change it goes into the `where`, as in `renameTeam`.
- **Keep:** the person is in every query. A test with somebody from another team comes first.

## In your files

```ts into="src/words/en.ts" after="  problems: {"
    lastOwner: "A team needs an owner. Make somebody else an owner first, or delete the team.",
```

```ts into="src/words/hu.ts" after="  problems: {"
    lastOwner: "Egy csapat nem maradhat tulajdonos nélkül. Előbb tegyél meg valaki mást tulajdonosnak, vagy töröld a csapatot.",
```
