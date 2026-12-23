# Apify tools for OpenClaw

This plugin adds four Agent tools:

- `apify_account_info`: verify the Apify token and inspect account metadata.
- `apify_search_actors`: search the Apify Store without starting an actor.
- `apify_dataset_items`: read an existing dataset without starting an actor.
- `apify_run_actor`: start an actor only when `APIFY_ALLOW_PAID_RUNS=true`.

## Security and cost defaults

The plugin reads `APIFY_TOKEN` from the process environment. Never commit the token or put it in plugin configuration. Add it through the private AI Control Center vault and connect the vault to the Gateway through the authenticated server-to-server sync before enabling this plugin.

Actor execution is disabled by default. Searching actors and reading existing datasets do not start compute. An operator must explicitly set `APIFY_ALLOW_PAID_RUNS=true` before the run tool can start an actor; actor runs may consume credits or incur charges.

## Runtime requirements

- OpenClaw 2026.5.17 or newer (Node 26.15.1+ recommended).
- Install the plugin's runtime dependency `typebox`.
- Add this directory to `plugins.load.paths` and enable plugin id `apify`.
- Ensure the Gateway process receives `APIFY_TOKEN` through a secure secret manager.
