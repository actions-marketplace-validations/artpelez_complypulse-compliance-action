# `complypulse` — Zero-Dependency EU Compliance CLI

Audit any public website across **4 mandatory compliance pillars** directly from your terminal or CI/CD pipeline — with **zero external npm dependencies** and **zero API key required**:

1. **GDPR Privacy & Google Consent Mode v2** — catches pre-consent GA4/Meta/TikTok trackers, GTM container leaks, initial cookies, and missing CMP signals.
2. **EAA June 2025 & WCAG 2.2 AA** — checks landmarks, missing alt text, unlabeled checkout inputs, viewport zoom locks, and CSS contrast defects.
3. **Email Auth & Anti-Spoofing DNS** — recursive RFC 7208 SPF 10-lookup counter, DMARC enforcement, 12-selector DKIM, MTA-STS, TLS-RPT, and CAA.
4. **OWASP Security Headers & Live Port-443 TLS** — inspects real SSL/TLS certificate expiry days, 7 OWASP headers, mixed content, and SRI.

Every scan prints a permanent shareable report URL (`https://complypulse.app/r/<slug>`) and a ready-to-paste README compliance shield badge.

---

## Quick Start

```bash
npx complypulse https://yourdomain.com
```

Fail CI if your overall score drops below `80`:

```bash
npx complypulse https://yourdomain.com --min-score 80
```

Emit machine-readable JSON for scripts or `jq`:

```bash
npx complypulse https://yourdomain.com --json
```

---

## CLI Options

| Flag | Description |
|---|---|
| `<url>` | Public website URL or hostname to scan (required) |
| `-m, --min-score <0-100>` | Exit with code `1` if overall score is below threshold |
| `--warn-only` | Emit warning without exiting `1` when below `--min-score` |
| `--json` | Output structured JSON instead of the formatted scorecard |
| `--github-summary` | Append a rich Markdown scorecard to `$GITHUB_STEP_SUMMARY` |
| `--summary-file <path>` | Append the Markdown scorecard to a custom file path |
| `--api <url>` | Override ComplyPulse API origin (default: `https://complypulse.app`) |
| `--no-color` | Disable ANSI colors (also respects `NO_COLOR=1`) |
| `-v, --version` | Show CLI version |
| `-h, --help` | Show CLI usage help |

---

## Example Output

```text
================================================================
COMPLYPULSE CP-4 AUDIT · example.eu
================================================================
OVERALL SCORE : 86/100 (GRADE B)

PILLAR BREAKDOWN
  Privacy & Consent v2  [################----]   80/100
  EAA 2025 / WCAG 2.2   [#################---]   85/100
  Email Auth (DNS)      [##################--]   90/100
  Security & Live TLS   [##################--]   89/100

TOP FINDINGS (2 total)
  [HIGH] 1 Missing OWASP Security Header(s)
  [MED ] No EAA / EN 301 549 Accessibility Statement Link Found

REPORT URL    : https://complypulse.app/r/aud_abc123
README BADGE  : [![ComplyPulse Compliance Score](https://complypulse.app/api/badge?domain=example.eu)](https://complypulse.app/r/aud_abc123)
GATE CHECK    : PASS (86 >= 80)
================================================================
```

---

## AI Assistants, GitHub Actions & Live Badges

- **Remote MCP Server (Claude Desktop, Cursor, Antigravity):** `https://complypulse.app/api/mcp`
- **Interactive Setup Hub & Live Badge Generator:** https://complypulse.app/integrations
- **GitHub Action:** see [`packages/github-action`](../github-action/README.md)

## License

MIT
