# GitHub

With this and a sandbox (`SANDBOX.md`) the assistant can change the code of a project and open a pull request. Without it the page **Builds** isn't there. It takes ten minutes, once for the whole app.

1. **Create a GitHub App** at [github.com/settings/apps/new](https://github.com/settings/apps/new), or in the settings of your organization.
   - Name: what people should see as the author of a pull request.
   - Homepage URL: the address of your app.
   - Callback URL: `https://your-domain/api/github`. Leave wildcard matching off.
   - Tick **Request user authorization (OAuth) during installation**.
   - Webhook: untick **Active**.
   - Repository permissions: **Contents** and **Pull requests**, both _Read and write_. Nothing else.
   - Where it can be installed: _Any account_ when your visitors bring their own projects, otherwise _Only on this account_.
2. **Generate a client secret and a private key** on the page of the app. The key is a file with `.pem`.
3. **Fill in the settings:**

   | Setting | Where it is |
   | --- | --- |
   | `GITHUB_APP` | The last part of the app's public address: github.com/apps/**your-app** |
   | `GITHUB_APP_ID` | _Client ID_, it begins with `Iv` |
   | `GITHUB_APP_SECRET` | The client secret |
   | `GITHUB_APP_KEY` | The content of the `.pem` file in one line: `awk '{printf "%s\\n", $0}' your-app.pem` |
   | `GITHUB_URL` | Only for a GitHub Enterprise Server of your own: its address |

4. **Protect your main branch** in every project: a pull request and a review before anything is merged. The app never writes to it, but a key that can write to branches could.

Then open **Assistant, Builds**, sign in to GitHub, choose a project and write down two commands: one that gets it ready (`bun install`) and one that checks it (`bun run check`).

## Previews and deployment

Connect the project to your host as usual: Vercel, Netlify and Cloudflare build a preview for each pull request, and write its address under it. Merging is the deployment. So this app needs no key of your host, and nobody can deploy through it.

## What gets where

- **Nothing in the sandbox can reach GitHub.** The app fetches the files and carries the changes out. Its key opens one project for one hour and is never put into a sandbox.
- **People only get projects they may write to.** GitHub says so when they sign in, and again every 30 days. Their own login is given back at once. Whoever loses access in between can open pull requests for up to 30 days, or until somebody takes the project away from the app at GitHub.
- **Exactly what was checked goes out.** The check runs in a fresh sandbox, with the command of the person. Links and files in `.github/workflows` don't go along, nor more than 300 files or 5 MB.
- **The registries see what is installed.** The command that gets a project ready can reach npm and Python, and so can a script in its packages. Don't connect a project whose code may not touch a public registry.
