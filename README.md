# ComplyPulse — EU Compliance GitHub Action, CLI & Remote MCP Server

Audit any public website across the 4 technical pillars enforced across the EU — **no API key required**:

1. **EU Privacy & Google Consent Mode v2** (pre-consent tracker leaks, 30+ CMPs, GTM X-Ray)
2. **EAA 2025 / WCAG 2.2 AA Accessibility** (DOM structure, labels, CSS contrast checks)
3. **Email Auth & Anti-Spoofing** (recursive RFC 7208 SPF 10-lookup counter, DMARC, 12 DKIM selectors, MTA-STS)
4. **OWASP Security Headers & Live TLS** (live port-443 certificate expiry, HSTS/CSP/COOP, SRI)

- **Web App:** https://complypulse.app
- **Integrations Guide:** https://complypulse.app/integrations
- **2026 EU Website Compliance X-Ray Study:** https://complypulse.app/study/eu-2026

> Automated technical diagnostic only — not legal advice, a formal regulatory audit, or official GDPR/EAA certification.

---

## 1. GitHub Action (CI Compliance Gate)

Add this step to `.github/workflows/compliance.yml`:

```yaml
name: Compliance Gate
on:
  pull_request:
  schedule:
    - cron: '0 8 * * 1'

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - name: Run ComplyPulse 4-Pillar Audit
        uses: artpelez/complypulse-compliance-action@v1
        with:
          url: 'https://yourdomain.eu'
          min-score: '70'
          fail-on-below: 'false'
```

Each run writes a 4-pillar Markdown scorecard directly to `$GITHUB_STEP_SUMMARY` with a permanent link to the full audit report (`/r/<slug>`) and a live SVG badge snippet.

---

## 2. Zero-Dependency CLI (`npx complypulse`)

```bash
npx complypulse https://yourdomain.eu
npx complypulse https://yourdomain.eu --json
npx complypulse https://yourdomain.eu --min-score 75
```

Requires Node.js >= 18. Zero runtime dependencies.

---

## 3. Remote MCP Server (Claude, Cursor, Windsurf, Antigravity)

Connect directly to the public Streamable HTTP MCP endpoint:

- **Endpoint:** `https://complypulse.app/api/mcp`
- **Server Card:** `https://complypulse.app/.well-known/mcp/server-card.json`

```json
{
  "mcpServers": {
    "complypulse": {
      "type": "streamable-http",
      "url": "https://complypulse.app/api/mcp"
    }
  }
}
```

### Available Tools
- `scan_domain_compliance` — Full 4-pillar audit with shareable report URL
- `check_email_auth_dns` — WAF-proof SPF, DMARC, DKIM, MTA-STS check
- `compare_domains_compliance` — Side-by-side Competitor Compliance Battle

---

## License

MIT © 2026 Arturo Pelegrín Jerez (ComplyPulse)
