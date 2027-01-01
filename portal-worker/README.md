# DMM client portal: portal.dmmkt.tech

A Cloudflare Worker with a D1 database, behind Cloudflare Access. Clients sign in with an emailed code. Owners approve work, see billing and ask for more usage. Team members see progress, files and usage. Admins (`ADMIN_EMAILS`) manage every client. DMM project managers, added under DMM team, see every active project and update stages, approvals and files, without prices, billing, requests or private notes.

## Install (once)

1. **Worker:** Cloudflare, Workers & Pages, Create, Import a repository, pick this repository. Name `dmm-portal`, root directory `portal-worker`, build command `npm test`, deploy command `npx wrangler deploy`. The first deploy creates the database and the address `portal.dmmkt.tech`. The portal shows "opens soon" until step 3.
2. **Sign-in:** Zero Trust, Integrations, Identity providers, add **One-time PIN**. Then Access controls, Applications, add a self-hosted application for `portal.dmmkt.tech` (whole domain, no path). Add an Allow policy that lists `alex@dmmkt.tech` and each client's email. Don't use "Everyone": each person who signs in counts toward the plan's user limit.
3. **Connect them:** put the team address (`https://<team>.cloudflareaccess.com`) in `TEAM_DOMAIN` and the application's AUD tag in `POLICY_AUD` in `wrangler.toml`, then push. Neither is a secret.

## Add a client

In the portal, add the client, then the person under People. Add the same email to the Access policy.

## Add a project manager

In the portal, All projects, DMM team, Add project manager. Add the same email to the Access policy. Turn access off there when they leave, and remove the email from the policy.

## Work

Each client has a Work tab: tasks grouped by project, nearest deadline first. Admins and project managers edit; clients read. Tasks marked private are sent only to admins.

## Messages

Finished phone calls are filed here by the Hermi Worker (see its README, Phone receptionist). The client's owner and team members, and admins, can read them and mark them handled. Project managers can't. Owners and admins can delete. Calls are removed after 12 months.

## API usage

Admins see DMM's own API usage. Add these as **Secrets** on the `dmm-portal` Worker (Settings, Variables and Secrets), never in this repository: `ELEVENLABS_API_KEY` (a key that can read the user's subscription), `ANTHROPIC_ADMIN_KEY` (a Claude Console Admin key), `OPENAI_ADMIN_KEY` (optional). Answers are kept for ten minutes. Other services are typed in by hand.

## Board

Admins see a Board tab: every project (ClickUp list) in the DMM space with its progress and dates, and its tasks in columns by status, live from ClickUp. Add a ClickUp personal token (ClickUp, Settings, Apps, API Token) as the Worker **Secret** `CLICKUP_TOKEN`. To show another space, set `CLICKUP_SPACE_ID`. The board is kept for two minutes; Check again asks ClickUp at once. Tasks are read only here; edit them in ClickUp.

## Rules

- No patient or health information. Files are links to your own storage.
- Requests for more usage don't charge anyone. DMM confirms, then adds an invoice with a payment link.
- Tests: `npm test`.
