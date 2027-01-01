# Whose is it: people, workspaces and projects

One design for every app, from a chat for one person to a product for companies. Written 1 January 2027 by two models that took each other's design apart in three rounds, with eight trials on Postgres 17 in between ([what each of them changed](research/second-opinion-2027-01-01.md#whose-is-it)). **Status: agreed, and being built in group 10b on [the board](tasks.md).** `tried` means it ran, `read` means source code or official documents, `counted` means our own code.

## 1. The answer

**Every private thing has one owner. An owner is a person or a workspace.** No feature asks which of the two it is.

```text
owner      a person, or a workspace with members
  └─ project      when there are any
       └─ things  chats, files, notes, bookings …
```

| App | Owner | Projects | What it has to install |
| --- | --- | --- | --- |
| A website, a tool without accounts | nobody, no column | | nothing |
| A chat for one person | the person | none | nothing |
| One person with one project | the person | none. One box around everything is no box | nothing |
| One person with several projects | the person | yes | `projects` |
| A few people who share everything | a workspace | none | `workspaces` |
| A product for companies | a workspace with roles and guests | yes, each with its own access | both |
| Own things and those of a company, as on GitHub | both | if wanted | `workspaces` |
| Many customers in one app | many workspaces | if wanted | `workspaces` |
| A project with members and nothing above it | a workspace that the screen calls "project" | none | `workspaces` |
| An installation for each customer | as above, once in each | | |

**Questions that are easy to mix up.** In a small app the answer is the same person each time. So each has its own name from the beginning:

| Question | Name |
| --- | --- |
| Whose is it? | `owner` |
| Who did it, who is meant? | `person`, or nothing when they are gone or nobody did it |
| Where does it lie? | `project`, or nothing |
| Who may do what with it? | `reach` |
| Who wrote this line, a model or a stranger? | `by`, as today |

What two owners share belongs to neither. An order between a buyer and a seller names both and has its own rules.

## 2. The names

**`workspace`, in the code, in the tables and in the address (`/w/…`).** It fits a family, a studio and a company. An organisation is sometimes a thing above several workspaces, as at Slack (read). A team is a group of people, a space is a place for pages at Confluence (read), a tenant is a word of operators, an account is a login here. On the screen it is a word in the words files, so a product calls it "Organisation", "Studio" or nothing at all.

## 3. What is in the database

```text
base          owners             id · person or nothing
`workspaces`  workspaces         id, which is the id of its owner · name
              workspace_members  workspace · person · owner, member or guest · joined
`projects`    projects           owner · id · name
both          project_access     owner · project · person · read, edit or manage
              projects.members   nothing, read or edit: what every member may
a feature     notes, files …     owner · project, once there are projects · person
```

1. **The id of an owner is a name:** `user:ada` or `workspace:4f0c…`. The database refuses a name that disagrees with its person, and a workspace over the name of a person (tried). Another kind of owner gets another word in front and its own table, and the base stays as it is.
2. **A trigger gives each account its owner.** Accounts are made in many places, by the login, by seeds and by tests. One that was forgotten would only fail much later.
3. **Whoever goes takes their things along.** Three different things can happen. Somebody leaves a workspace: their membership goes, and nothing else. An account is deleted: its owner and everything of it goes, and what they wrote in a workspace stays there without their name (tried). A workspace is closed: its row in `owners` is deleted, never only the one in `workspaces`, and everything follows. Money, running work and files in a store need more than that and end first, in `leaving.server.ts`.
4. **A file without an owner is one to clear away.** Its row stays until the store has deleted it (tried).
5. **The server makes the id of a workspace.** An id from the browser only says that a form was sent twice. Otherwise somebody could make a deleted workspace again and find its leftover credits.
6. **Place comes from one file.** A table says `...place()` and `...placeKeys(t)`. The block `projects` changes that one file, and all tables get their column, key and index. Files, workspaces and projects were installed in all six orders with rows in between, and the database was the same each time (tried).
7. **A thing and its project have the same owner,** because the key goes over both columns. So has a piece of a document and its file. Messages, notes and pieces of an answer have no owner of their own, they belong to their conversation.

## 4. Who may do what

| Role | In the workspace | In its projects |
| --- | --- | --- |
| owner | everything, also money, members and closing | everything |
| member | what lies in no project | what `members` of the project says, and what was given |
| guest | nothing, not even the list of members | what was given |

`read < edit < manage`, and the highest counts. A new project starts with "members may edit", one that was moved in starts closed. An admin without a say about money comes when somebody needs one.

**One rule in one place.** `reach` gets the home somebody is in, the thing and what they want, and gives a condition for the query. A list, a change and a decision about one thing use the same one.

- **Blocks only add ways in.** Each brings its way in `reaches.server.ts`, and `server/reaches.ts` lists them. Without any, the rule is: it is yours.
- **What limits stands outside.** A suspended person, a key that may only read and a private chat are never opened by another way in. Our first draft had everything in one sum, and the owner of a workspace read private chats.
- **Every question names one home.** With that a page takes below 4 ms among 400,000 rows, and about 600 ms without it (tried). An inbox over several workspaces asks for each and merges: 2 ms for 50, 38 ms for 500 (tried).
- **Before something is written, the place is held:** first the workspace, then the project, both shared, and then `reach` is asked again. Every change of a role, an access or `members` takes the same two rows for itself, in the same order. Without it somebody who was taken out a moment ago still wrote, 166 times in 200 tries, and with it never (tried). Nothing is held while a model or a store is asked.
- **Each membership has a number of its own, `joined`.** Work that waits keeps it. Whoever comes back gets what the role gives now, and neither old access nor old work wakes up again.
- **A chat in a workspace is private** until its writer shares it with everybody who reaches its place. That holds for its notes and traces too. A file added to a chat names its conversation in a column and is seen by whoever sees that. A file of the library stays as it was, also when a chat uses it, and the page that shares a chat says that quotes from it are shared. The workspace sees what a private chat cost. Memory, skills, connected accounts and "always allow" stay with the person.

`bun run check` knows every table with a place. Only its own feature may import it, and each function there that touches it names `reach` or stands in a list with the reason why not. That doesn't see a second query in the same function. So a stranger, a guest and somebody who was taken out try every function too.

## 5. Growing, and back

| Step | What happens to the data |
| --- | --- |
| Add `projects` | Everything stays, and lies in no project |
| Add `workspaces` | Everything stays with its person. Workspaces are new owners |
| Hire somebody | One chosen project moves into a workspace, with everything in it and nothing else. Whoever moves it may manage it here and own things there, and there is room. Waiting work ends first, old access goes, and it arrives closed. Private chats stay private. What it cost before stays with who paid |
| Several workspaces of one company | Later: a common payer. Nothing in them moves |
| Back to one person | The same move in the other direction. Private chats of others don't come along: they have to be shared or deleted first. Then the workspace is closed |

**It ends at three levels.** Folders can lie in folders, but they own nothing. Something with its own members, money and keys is a workspace, whatever the screen calls it. A tree of owners would make "why can they see this?" a question that nobody can answer.

## 6. Money and keys

- **The home pays.** A call counts against the workspace, against what this person may use in it, and against the whole service, in one step. Bought credits replace the plan they belong to and never a limit for a person.
- **Who buys, who pays and who gets it** are three columns of a purchase. Only who pays sees cards and invoices.
- **A key of a person** is a smaller copy of them and ends with them. **A key of a workspace** is a participant of its own: it gets its access given, and stays when its maker leaves. The second kind comes later, in its own table beside `project_access`. Nothing that exists has to change for it.
- **Rights, credits, consent and history** keep a name without a reference, because it may also be a code or "everyone".

## 7. What has to change

| Part | Today (counted) | Then |
| --- | --- | --- |
| Templates 5, 6, 7 | `user_id` at everything | `owners`, and `owner` at what may be shared. Logins, second steps and notices keep their person |
| `teams` | a workspace in everything but its name, and an empty one is deleted even when it pays | `workspaces`, closed in steps |
| `uploads`, `access`, `selling`, `agreed` | take a name | `uploads` gets a place, the others keep the name |
| Chats, documents and usage | `user_id` | `owner` and `person` |
| `7-ai-agents` | tables `projects` and `members` of its own | its projects become repositories, its members helpers |
| `8-agent-service` | has `owners` already, under the name `user` | the same name as everywhere. Who is a member stays a question for the app that asks |
| Work that waits | may outlive the right to do it | asks again before it begins and before each step. Clearing up goes on without a person |

**Getting there is one step, this once.** The rule is to add first and remove a release later. Nobody runs these templates yet but we, so old and new never run side by side: the next main version changes the columns at once, and the old server stops first. The SQL for it stands in one file per template, and `scripts/updates.ts` runs exactly that file on a database with rows in it. From then on the rule holds again.

**Row level security** is a second lock for later, for apps whose customers don't know each other. It has to know projects and private chats too.

## 8. What we looked at and left out

- **A workspace for everybody, also for one person.** Then a chat for one person has members, roles and a last owner who can't leave.
- **Names without a table of owners.** The database took a note for nobody, and a deleted workspace left its notes behind.
- **`user_id` in small apps and `owners` later.** Each block would need two forms.
- **Keeping the row of a closed owner for good.** Then nothing is deleted with an account, and a forgotten block keeps personal data.
- **A column `project` that is always there, or a table between things and projects.** The first is unchecked without the block, the second loses the key to the thing.
- **Everything into a new workspace as the first step to a team.** Somebody who hires has other clients and private chats too.
- **The organisation plugin of Better Auth.** No projects, and three advisories about this part in 2026 (read). It becomes the better choice when companies want their own login, and then it replaces our members.
- **A template "SaaS", a service or a language for rights, groups in groups, a "no" for one person.**

## 9. What has to be true

The list that both of us signed. Each line gets a test.

1. Every account has exactly one owner, whoever made it, and the database refuses a false name.
2. An app without workspaces has no table of them, and asks no additional question for it.
3. A thing for nobody, or in a project of somebody else, is refused by the database.
4. Deleting a person or a workspace deletes what they owned, and keeps what is needed to end money and work.
5. A file without an owner opens for nobody, and disappears from the store even when that failed before.
6. A deleted workspace can't be made again and get anything back.
7. The blocks end in the same database in every order.
8. A list, a change and a decision agree for a stranger, a guest, a member, an owner and somebody who was taken out.
9. Nothing is written with a right that was taken away before the place was held: a membership, an access or an open project.
10. Whoever leaves loses every access, and the work that waited for them ends. Coming back gives only what the new membership gives.
11. As long as a chat is private, nobody else gets its words or what was made from them: not in a list, a file, a search, a trace, an export or the answer of a model.
12. A moved project takes everything in it and nothing else, and no old access.
13. A call is in the books once, and every limit that applies holds, also with credits.
14. Work that waited stops when its person may no longer do it, and clearing up doesn't.
15. An app with data grows from one person to a company and back, and nothing is lost or seen by somebody else.
