# CI/CD setup

## What runs automatically

| Workflow | When | What it checks |
|---|---|---|
| `ci.yml` | every pull request, every push to `main` | client lint + build + audit, server lint + syntax + boot smoke test + audit, AI-service syntax, secret scan (Gitleaks) |
| `codeql.yml` | pull requests, pushes to `main`, weekly | GitHub CodeQL security analysis (JavaScript and Python) |
| Dependabot | weekly (Mondays) | opens pull requests for outdated or vulnerable dependencies |

`CI passed` (the last job in `ci.yml`) is the one check to require in branch protection. It fails if any other job fails.

Run the same checks locally before pushing:

```bash
cd client && npm ci && npm run lint && npm run build
cd ../server && npm ci && npm run lint && npm run check && npm run smoke
```

## Render (deploys)

1. On **each** service (server and client): Settings, Build & Deploy, set **Auto-Deploy** to **After CI Checks Pass**.
2. Server service: set **Health Check Path** to `/health`.
3. Server service environment variables:
   - `CLIENT_URL` = the client's public URL, for example `https://your-client.onrender.com` (no trailing slash). **The API now only accepts browser requests from this origin.** It is also used by Socket.IO.
   - `MONGO_URI`, `JWT_SECRET`, `AI_SERVICE_URL`, `AI_SERVICE_TOKEN` as before.
4. Never add `paths:` filters to `ci.yml`. Render does not deploy a commit that has no checks.

## Repo owner tasks (Settings pages only the owner can open)

1. **Token for the weekly report bot.** Create a fine-grained personal access token limited to this repository with **Contents: Read and write** only, and save it as the Actions secret `REPORT_PUSH_TOKEN`. Then change `token:` in the checkout step of `auto_weekly_report.yml` to `${{ secrets.REPORT_PUSH_TOKEN }}`. Note the token's expiry date.
2. **Protect `main`** (Settings, Rules, Rulesets): require a pull request with 1 approval, require the **CI passed** check, block force pushes and deletions, and add the **Repository admin** role to the bypass list (mode: Always).
3. Turn on **secret scanning with push protection** (Settings, Code security).
4. If code scanning "Default setup" is enabled, switch it off, because `codeql.yml` replaces it.
5. Test by running the weekly report workflow by hand (Actions tab, Run workflow). Its push to `main` must still succeed.

Do step 2 only after steps 1 and 5 work, otherwise the next weekly report commit will be rejected.

## Known exceptions

- `npm audit` on the client gates on **critical** only for now. `react-router` 6 has a high-severity advisory that needs the major upgrade to v7, and `vite`/`esbuild` advisories only affect the local dev server. After upgrading, change `--audit-level=critical` to `high` in `ci.yml`.
- Lint reports warnings (unused variables, React hook suggestions) without failing. Only real errors fail the build.
