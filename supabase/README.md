# Enable GitHub sign-in

The site runs on GitHub Pages. Supabase handles the GitHub OAuth exchange and stores one private progress record per account. A build with no Supabase settings stays local and makes no auth requests.

## 1. Create the progress table

Create a [Supabase project](https://supabase.com/dashboard) and open its SQL editor. Run [progress.sql](progress.sql). It creates the table, its [row-level security policy](https://supabase.com/docs/guides/database/postgres/row-level-security) and the function the app uses to read and update checkmarks. Leave the Data API enabled for the public schema.

## 2. Connect GitHub

1. In Supabase, open **Authentication → Sign In / Providers → GitHub**. Copy the callback URL for your project.
2. [Register a GitHub OAuth app](https://github.com/settings/applications/new) with a name such as AI Learning Roadmap. Use the URLs below, replacing the project reference with your own.
3. Generate a client secret and enter it with the client ID in the Supabase GitHub provider settings. Enable GitHub and save. Keep the secret there. The client requests no repository access.
4. In Supabase **Authentication → URL Configuration**, set the site URL to the published site. Add its exact address to the redirect allowlist, including the trailing slash. If you also link to the explicit `index.html` address, add that too.

| Setting | Value |
| --- | --- |
| GitHub homepage and Supabase site URL | `https://ravinayak07.github.io/ai-learning-roadmap/` |
| GitHub authorization callback | `https://<project-ref>.supabase.co/auth/v1/callback` |
| Optional local redirect | `http://localhost:8000/` |

For a fork or custom domain, substitute your own site URL. Use an origin you control and trust for signed-in sessions. See [GitHub provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-github) and [redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

## 3. Configure the Pages build

In the repository, open **Settings → Secrets and variables → Actions → Variables** and add two [repository variables](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables).

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | The project's `sb_publishable_…` key |

Both values are public in the built site. Never use the GitHub client secret, a service role key or an `sb_secret_` key here. See [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys).

After the code is on the deployment branch, run **Actions → Deploy site** or push to `main`. A build with just one setting or a secret key fails before writing the site.

## Try it locally

Install the Python requirements from the [project README](../README.md). Add the local redirect above in Supabase. From the project root, substitute both public settings and run the following commands.

```sh
SUPABASE_URL='https://<project-ref>.supabase.co' \
SUPABASE_PUBLISHABLE_KEY='sb_publishable_…' python3 scripts/build.py
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost](http://localhost:8000/) and sign in. Opening `index.html` directly always uses guest mode. To revert the local build, run `python3 scripts/build.py` without either variable.

## Verify sync

1. Check a lesson as a guest. Sign in with GitHub and choose **Copy to my account**.
2. Open a second browser profile, sign in with the same GitHub account and verify the lesson is checked.
3. Uncheck that lesson. In the first browser, open **Account → Sync now** and verify the change.
4. Sign out. The first browser should show its original guest progress. A different account should see only its own checkmarks.

The app refreshes on sign-in, writes, reconnect and return to the tab. Normal saves update only changed checkmarks. If two devices edit the same item, the last update received by the database wins. Imports and resets intentionally replace the complete record after confirmation. Unsynced edits are cached under the account ID in that browser and retried after reconnection. Signing out while changes are pending leaves that cache on the device. On a shared device, wait for sync to finish before signing out.

## Run the automated tests

From the project root, build the site first. With Node.js 22 or newer, install the test dependencies and run the suite.

```sh
npm install --prefix tests --no-save --package-lock=false playwright@1.66.1 @electric-sql/pglite@0.6.4 @supabase/supabase-js@2.121.0
tests/node_modules/.bin/playwright install chromium --only-shell
node --test tests/progress.test.cjs
```

The tests use two isolated Chromium profiles, the pinned Supabase browser client, simulated OAuth responses and a temporary PostgreSQL database. They run without GitHub credentials. The sign-in check against your registered app still requires the live setup above.
