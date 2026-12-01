# Security

## Reporting a vulnerability

Please report security problems privately through GitHub: open the repository's **Security** tab and select **Report a vulnerability** (https://github.com/resp76/token-saver/security/advisories/new). Don't open a public issue for a vulnerability.

Include what you found, the steps to reproduce it, and the version (see `.claude-plugin/plugin.json`). You should get a reply within 7 days. Fixes go out in a new release, noted in [CHANGELOG.md](CHANGELOG.md).

## Supported versions

Only the latest release on `main` gets security fixes.

## Scope

token-saver runs only on your machine: it makes no network connections and sends no data anywhere. [What it runs and writes](README.md#what-it-runs-and-writes) lists every command it runs and every file it writes.
