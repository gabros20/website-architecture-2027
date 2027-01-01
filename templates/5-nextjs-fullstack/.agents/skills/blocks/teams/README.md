# Teams

Several people share data: companies, workspaces, clubs, families. The team owns the data, a member only reaches it.

- Everything a team owns has a `team_id` and no owner of its own. Then it stays when a person leaves.
- Every query asks for the team **and** the person. There is no "is this my team" question to forget.
- Put the team into the address (`/t/<id>/…`), not into the session. Two tabs can then show two teams.
- An invitation goes to an address, so connect mail first. Only an account that has confirmed this address can join. Without mail nobody can do that, so nobody can be invited, and the page says so.
- **The mail names neither the team nor a person.** Somebody chose those words, and it goes to strangers. The page behind the link tells the team, and only to the account it was sent to.
- Everybody finds their teams at `/teams`. A team is at `/t/<id>`, with its members, invitations and name. Put a link to `/teams` where yours fit, for example into the header.

## What is in it

| | |
| --- | --- |
| Brings along | [limits](../limits/README.md), [lists](../lists/README.md) |
| Used by | [public-api](../public-api/README.md) |
| Pages | `/join/<id>` (signed in), `/t/<team>` (signed in), `/teams` (signed in) |
| Tables | `invitations`, `team_members`, `team_projects`, `teams` |
| To call from your code | `createProject`, `createTeam`, `exportProjects`, `heldRole`, `inTeam`, `invitationPage`, `invite`, `join`, `lock`, `onlyOwnedBy`, `projectsOf`, `renameProject`, `roleIn`, `sendInvitation`, `teamPage`, `teamsOf` |
| Adds itself to | `server/keep.ts`, `server/leaving.ts` |
| Tests | `src/features/teams/members.test.ts`, `src/features/teams/page.test.ts`, `src/features/teams/projects.test.ts`, `src/features/teams/race.test.ts`, `src/features/teams/store.test.ts`, `tests/e2e/teams.spec.ts` |

## Where it stops

- Projects are an example of what a team owns: a table and its queries, without a page. `exportProjects` makes a file of them, see [lists](../lists/README.md).
- One person can send 50 invitations in a day.
- An invitation opens no account where `SIGN_UP` is set: an address from outside has to be on that list too.
- A team always has an owner: whoever would leave it without one gets `lastOwner`, also when they delete their account. `onlyOwnedBy` says which teams those are, for a sentence on the account page. A team that only this person is in goes with the account.
- `deleteTeam` deletes what points to the team in this database. A right or a subscription with the owner `team:<id>` is only a name, so end those in the same transaction first. [selling](../selling/README.md) sells to people and not to teams.
- `membersOf` gives everybody at once, and the page shows them all. For companies with a thousand people read it page by page, like `projectsOf`.
- There are two roles. More than two, or permissions that customers define themselves? Look at the `organization` plugin of Better Auth. Call it on the server and keep its addresses out of `authCalls`. Company logins (SAML, OIDC) are its `sso` plugin.
- Paying for places isn't here. How to add it stands below.

## While a page is open

- **Somebody was taken out, or has another role now:** the next click says so or finds no such page. Nothing is changed.
- **The answer got lost:** the form for a new team sends the same number again, and it is one team.
- **An invitation was taken back or used:** its link says that it is over.

## Build on it

- **A page of yours for a team** goes beside the one that is there, under `/t/<id>/`. Begin it with `teamPage`, or with `inTeam` in your own query.
- **Something of yours that a team owns:** copy `projects.server.ts` and the table `team_projects`: `team_id`, an index that begins with it, `inTeam` in every `where`, and a `version`. Your form sends the version that it showed, and `renameProject` says `changed` to whoever comes second. For something new ask `heldRole` in the same transaction.
- **Handing over** is two buttons on the page: make the other person an owner, then yourself a member. As one button it is `setRole` twice, in one transaction.
- **Another change of who is in it** belongs into `members.server.ts`: lock the team, ask for the role, change, and see that an owner is left. Lock it with `no key update`. A plain `update` lets whoever leaves and whoever adds something wait for each other.
- **Places that cost money:** [access](../access/README.md) keeps how many a team has, as `credits: { seat: 5 }` for the owner `team:<id>`. Never spend them, count the people instead, and nothing has to be given back when somebody leaves. In `join`, after the new member is in:

  ```ts
  const people = await tx.$count(teamMembers, eq(teamMembers.teamId, used.teamId));
  if (people > (await left(tx, `team:${used.teamId}`, "seat"))) throw new Expected("full");
  ```

  The team is locked there, so two people can't take the last place, and the invitation stays for later. With a smaller plan nobody is thrown out and nobody new gets in. The owner takes a place too. `full` needs its sentence in `teamProblems`.
- **What only owners may do** asks for the role in the same transaction, as `invite` does. For a change it goes into the `where`, as in `renameTeam`.
- **Keep:** the person is in every query. A test with somebody from another team comes first.

## In your files

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { teamProblems, teamWords } from "./teams.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  teams: teamWords,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...teamProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { teamProblems, teamWords } from "./teams.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  teams: teamWords,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...teamProblems,
```
