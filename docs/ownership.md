# Whose is it: people, workspaces and projects

One design for every app, from a chat for one person to a product for companies. Written 1 January 2027 with [a second opinion](research/second-opinion-2027-01-01.md#whose-is-it). **Status: proposed, group 10b on [the board](tasks.md).** `tried` means it ran on Postgres 17, `read` means source code or official documents, `counted` means our own code, `opinion` is a judgement.

## 1. The answer

**Everything has an owner. An owner is a person or a workspace.** The rest of the code never asks which of the two it is.

```text
owner      a person, or a workspace with members
  └─ project      when there are any
       └─ things  chats, files, notes, bookings …
```

Workspaces and projects are blocks. An app that needs neither has neither.

| App | Owner | Projects |
| --- | --- | --- |
| A website, a tool without accounts | nobody, no column | |
| A chat for one person | the person | none |
| One person with one project | the person | none. One box around everything is no box |
| One person with several projects | the person | yes |
| A few people who share everything | a workspace | none |
| A product for companies | a workspace with roles and guests | yes, each with its own access |
| Own things and those of a company, as on GitHub | both | if wanted |
| Many customers in one app | many workspaces | if wanted |
| An installation for each customer | as above, once in each installation | |

**Five questions that are easy to mix up.** In a small app the answer is always the same person. So each has a name of its own from the beginning:

| Question | Name |
| --- | --- |
| Whose is it? | `owner` |
| Who did it? | `by`, a person or a key |
| Where does it lie? | `project`, or nothing |
| Who may use it? | access |
| Who pays? | the payer |

## 2. The names

**`workspace`, in the code, in the tables and in the address (`/w/…`).** It fits a family, a studio and a company. An organisation sounds like a company and is sometimes a thing above several workspaces, as at Slack (read). A team is a group of people, a space is a place for pages at Confluence (read), a tenant is a word of operators, an account is a login here. On the screen it is a word in the words files, so a product calls it "Organisation", "Studio" or nothing at all.

## 3. What is in the database

```text
owners           id "user:ada" or "workspace:w1" · user_id or workspace_id · closed_at
workspaces       name                                        ┐ block `workspaces`
workspace_members  owner · person · owner, admin, member, guest ┘
projects         owner · id · name                           ┐ block `projects`
project_access   owner · project · person · read, edit, manage ┘
notes, files, …  owner · project or nothing · by
```

**`owners` is there in every template with accounts.** It is one small row for each person. In exchange a block has one form, with a real reference, and works for a person and for a workspace without a change. `8-agent-service` has the same table already (counted).

Tried:

1. A thing for an owner that doesn't exist is refused. So is a project of somebody else, and access for somebody who is no member.
2. An open owner always has a person or a workspace behind it, and never both.
3. A closed owner stays as an empty row. Its name can't be made again, so nobody inherits old files.
4. Whoever leaves a workspace loses all its projects at the same moment.
5. A project moves from a person into a workspace with one change, and what is in it follows.

A name as text takes more room than a number: 81 MB instead of 57 for a million rows with an index, and the same time for a question within a millisecond (tried). Our ids of people are text anyway, and rights, proofs and history already use these names, also for a code or a stranger. Those need no row in `owners`.

## 4. Who may do what

| Role | In the workspace | In its projects |
| --- | --- | --- |
| owner | everything, also pay, hand over and close | everything |
| admin | members, nothing about money | everything |
| member | what lies in no project | what was given |
| guest | nothing | what was given |
| key | nothing | what was given |

`read < edit < manage`, and the strongest wins. No "but not this one", no roles that a customer makes.

**A list and a decision, and they are not the same:**

- The list of owners that somebody can switch between. It is for the menu and never for a decision.
- `can`, one function that gets the person, what they want to do and with what. It decides, and the same rule stands in the `where` of every list.

We had only the first one in mind. A guest who was invited to one project then saw everything in the workspace (tried). Without the block `workspaces`, `can` is one line: it is yours. The block adds its rules there, the way blocks add themselves to other lists.

**A personal project is shared by moving it into a workspace.** That is one rule less to understand. An app that wants to share one thing with one person and keep it can add a small table for that.

**A conversation in a workspace can be private.** It belongs to the workspace, which pays and decides how long it is kept, and only its writer reads it. Whether an admin may look is for the product to say, and the page has to say it too.

## 5. Growing, and back

| Step | What happens to the data |
| --- | --- |
| Add `projects` | Everything stays. What has no project lies beside them |
| Add `workspaces` | Everything stays with its person. Workspaces are new owners |
| Move a project up | Somebody who may do it on both sides. There has to be room, access is given anew, and waiting work is asked about |
| Several workspaces of one company | They get a common payer and a common login. Nothing in them moves |
| Back to one person | A project is moved down. Money, access and members end first |

**It ends at three levels.** A project with members, money and keys of its own is a workspace, whatever the screen calls it. Folders can lie in folders, but they own nothing. A tree of owners would make "why can they see this?" a question that nobody can answer.

## 6. What has to change

| Part | Today (counted) | Then |
| --- | --- | --- |
| `uploads`, `access`, `selling`, `agreed` | take a name as owner | the reference, and who pays apart from who gets it |
| `teams` | is a workspace in everything but its name | `workspaces`, with an end: today an empty one is deleted, also when it pays |
| `keys` | belong to a person and go with them | keys of an owner too, which stay when their maker leaves |
| Chats, documents and limits in `6-ai-chat` and `7-ai-agents` | `user_id` | `owner` and `by` |
| `7-ai-agents` | has tables `projects` (repositories of GitHub) and `members` (helpers) | the first gets its true name. Memory, skills and connected accounts stay with the person |
| `8-agent-service` | has owners, and knows nothing of members | stays so. The app decides, and says for whom it asks |
| `jobs`, runs of agents | may outlive the right to do it | carry owner and person, and ask again before they do something. Clearing up after somebody goes on without them |
| `profile`, `second-step`, `notices`, `staff` | belong to a person | stay so |

**Row level security** is a second lock for apps whose customers don't know each other. It is a choice. Whoever owns the tables isn't bound by it without `FORCE`, and behind a pooler it may only be set for one transaction (read). The rules have to know projects too, or a guest sees everything (tried).

## 7. What we looked at and left out

- **A workspace for everybody, also for one person.** One kind of owner, and simple. But then the chat for one person has members, roles and a last owner who can't leave. Right for a collection that only makes products for teams.
- **Names without a table of owners.** Our first draft. The database then takes a note for nobody, and a deleted workspace leaves its notes behind.
- **`user_id` in small apps and `owners` only later,** as the second opinion suggests. Then each block needs two forms, and every app that grows a large migration.
- **The organisation plugin of Better Auth.** It has members, roles and invitations, and no projects. In 2026 it had three advisories about this very part (read). It becomes the better choice when companies want their own login, and then it replaces our members. Two places that say who is a member are worse than either.
- **A template "SaaS", a service for rights, a language for rights, groups in groups.**
