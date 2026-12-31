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
| To call from your code | `createProject`, `createTeam`, `exportProjects`, `heldRole`, `inTeam`, `invite`, `join`, `onlyOwnedBy`, `projectsOf`, `renameProject`, `roleIn`, `teamsOf` |
| Adds itself to | `server/leaving.ts` |
| Tests | `src/features/teams/projects.test.ts`, `src/features/teams/race.test.ts`, `src/features/teams/store.test.ts` |

## Where it stops

- There are no pages. Here are the tables, the queries, the invitation, and projects as the example of what a team owns.
- Nobody can leave a team, be removed or become an owner yet. An account can be deleted: a team that only this person is in goes too, and the only owner of a team with others has to stay. `onlyOwnedBy` says which teams those are, for a sentence on the account page.
- There are two roles. More than two, or permissions that customers define themselves? Look at the `organization` plugin of Better Auth. Call it on the server and keep its addresses out of `authCalls`. Company logins (SAML, OIDC) are its `sso` plugin.
- Paying for places isn't here. Count the members against a right from [access](../access/README.md), with the owner `team:<id>`.

## Build on it

- **Something of yours that a team owns:** copy `projects.server.ts` and the table `team_projects`: `team_id`, an index that begins with it, and `inTeam` in every `where`. For something new ask `heldRole` in the same transaction.
- **Leaving and removing** are a `delete` in `team_members` that never takes the last owner. Lock the row of the team first, or two owners leave at the same moment.
- **What only owners may do** asks for the role in the same transaction, as `invite` does. For a change it goes into the `where`, as in `renameProject`.
- **Keep:** the person is in every query. A test with somebody from another team comes first.

## In your files

```ts into="src/words/en.ts" after="  problems: {"
    lastOwner: "You're the only owner of a team that others are in. Make somebody else an owner first.",
```

```ts into="src/words/hu.ts" after="  problems: {"
    lastOwner: "Egy csapatnak te vagy az egyetlen tulajdonosa, és mások is tagjai. Előbb tegyél meg valaki mást tulajdonosnak.",
```
