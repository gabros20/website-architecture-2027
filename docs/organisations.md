# Organisations, members and projects

What a product needs when companies use it and not only people. Written 1 January 2027. **Status: proposed, the cards are 10.5 to 10.10 on [the board](tasks.md).** `read` means source code or official documents, `counted` means our own code, `opinion` is a judgement. Nothing of other projects was run.

## 1. The answer

**An organisation owns everything. Members belong to it, projects belong to it, and a project says which members may do what.** A team, in the sense of a group of people, never owns anything. It only saves you from giving the same five people access one by one.

```text
organisation ── pays, has the limits, owns every row
  ├─ members        owner · admin · member · guest
  ├─ projects
  │    └─ access    which member may read · edit · manage
  ├─ groups         later: several members under one name, for access only
  └─ keys           programs that work for the organisation and outlive whoever made them
```

Langfuse, Plane and Infisical do it this way (read). Documenso lets a team own things and has no projects (read). When a team owns things, somebody who changes teams takes them along or loses them, and there is no good answer to either.

Our block `teams` is already an organisation in everything but its name (counted): members, invitations, the last owner can't leave, races tested on Postgres. So it gets the right name, `orgs`, and grows. It is no new beginning.

## 2. Who may do what

| Role | In the organisation | In a project |
| --- | --- | --- |
| owner | everything, also pay, hand over and close | everything |
| admin | members and groups, nothing about money | everything |
| member | sees the names of the others | only what was given |
| guest | sees nobody | only what was given, read or edit |
| key | nothing | only what was given |

`read < edit < manage`. The strongest right wins. There is no "but not this one", no group inside a group and no role that a customer makes: each of them makes the question "why can they see this?" hard to answer. They come when a customer asks, and not before.

## 3. What the database promises

An application forgets a condition one day. So these don't depend on it.

1. **Every row that belongs to an organisation says which one**, and that never changes.
2. **A project, its members and what lies in it are of the same organisation.** The foreign key has both columns, `(org_id, project_id)`, so a wrong pair can't be saved, also by hand. None of the four projects we read does that.
3. **Whoever leaves the organisation loses every project at the same moment**, because the rights hang on the membership. Infisical had to clear up rows that kept people inside after they were removed (read).
4. **An organisation that pays never stands without an owner.** Today an empty team is deleted (counted). With a subscription somebody would go on paying for nothing.
5. **An id is never used again.** Access and files know their owner only as a text such as `team:<id>`. A new organisation with the id of an old one would inherit its files.
6. **A last place is given once**, also when two invitations are accepted at the same moment.

### A second lock: row level security

Postgres can hide the rows of other organisations by itself, so a forgotten condition shows nothing. Worth it when customers who don't know each other share one database, and too much for everybody else. So it is a choice and no duty.

It has traps (read), and the test has to show each one: whoever owns the tables isn't bound by it without `FORCE`, a unique index still gives away that something exists, and behind a pooler the organisation may only be set for one transaction. The test uses one connection for two organisations in turn, with an error in between.

It doesn't decide who may see what. An application that takes the organisation from the address without asking for the membership shows everything, with or without it.

## 4. What the other blocks need

| Block | What changes |
| --- | --- |
| `selling`, `access` | Three people who may be different: who pays, who gets it, and who may look at the invoices. Today all three are one (counted) |
| `keys` | A key of the organisation beside the key of a person. It stays when its maker leaves |
| `limits`, usage of models | A limit for the organisation beside the one for a person |
| `uploads` | The organisation owns the file, the project says who sees it |
| `jobs`, runs of agents | Who asked and for which organisation is saved with the work, and asked again before something happens. Somebody can lose their access while it waits |
| `history` | The organisation, the person and the program, each in a column |

**The address says which organisation it is** (`/o/<name>/…`), and not the session. With two tabs open, a session would save into the wrong one.

## 5. Why not the plugin of Better Auth

It has members, invitations, roles and the active organisation, and it would save us that code. It has no projects, no unique pair of person and organisation in its tables, and three advisories in 2026 about this very part: an admin could invite an owner, an invoice went to the wrong organisation, a member could register the login of a company (read). Projects, the keys with two columns, money and files would stay with us either way.

So we keep ours. It becomes the better choice when a project needs the login of a company (SAML, SCIM), because that is hard to build and the plugins share its tables. Then it replaces our members. **Two places that say who is a member are worse than either.**

## 6. What we don't build

No organisation above organisations. No language for rights. No template "SaaS": `orgs`, `projects`, `selling` and `keys` in `5-tanstack-start-fullstack` are one, and a test that puts them together proves it.
