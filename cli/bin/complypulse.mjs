#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const CLI_VERSION = '1.0.0';
export const DEFAULT_API_BASE = 'https://complypulse.app';

export const HELP_TEXT = `ComplyPulse CP-4 Compliance CLI v${CLI_VERSION}
Zero-dependency 4-pillar EU compliance scanner (GDPR Consent Mode v2, EAA 2025 / WCAG 2.2 AA, SPF/DMARC/DKIM, OWASP TLS).

Usage:
  complypulse <url> [options]

Arguments:
  <url>                     Public website URL or hostname (e.g. https://example.eu)

Options:
  -m, --min-score <0-100>   Fail with exit code 1 if overall score is below threshold
  --warn-only               Print warning instead of exiting 1 when below --min-score
  --json                    Print structured JSON result (for CI scripts & jq)
  --github-summary          Append rich Markdown scorecard to $GITHUB_STEP_SUMMARY
  --summary-file <path>     Append Markdown scorecard to a custom file path
  --api <url>               Override ComplyPulse API origin (default: ${DEFAULT_API_BASE})
  --no-color                Disable ANSI terminal color output
  -v, --version             Print CLI version
  -h, --help                Show this help message

Examples:
  npx complypulse https://example.eu
  npx complypulse example.eu --min-score 80
  npx complypulse https://example.eu --json
`;

/**
 * Parses CLI arguments into a strongly validated options object.
 * @param {string[]} argv
 */
export function parseArgs(argv) {
  const result = {
    url: null,
    minScore: null,
    json: false,
    warnOnly: false,
    noColor: false,
    apiUrl: DEFAULT_API_BASE,
    githubSummary: false,
    summaryFile: null,
    help: false,
    version: false,
    error: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (token === '-h' || token === '--help') {
      result.help = true;
      return result;
    }

    if (token === '-v' || token === '--version') {
      result.version = true;
      return result;
    }

    if (token === '--json') {
      result.json = true;
      continue;
    }

    if (token === '--warn-only') {
      result.warnOnly = true;
      continue;
    }

    if (token === '--no-color') {
      result.noColor = true;
      continue;
    }

    if (token === '--github-summary') {
      result.githubSummary = true;
      continue;
    }

    if (token === '-m' || token === '--min-score' || token.startsWith('--min-score=')) {
      const rawVal = token.includes('=') ? token.slice(token.indexOf('=') + 1) : argv[++i];
      if (rawVal === undefined || rawVal === '') {
        result.error = 'Missing value for --min-score (expected an integer between 0 and 100).';
        return result;
      }
      const parsed = Number(rawVal);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
        result.error = `Invalid --min-score value "${rawVal}". Expected a number between 0 and 100.`;
        return result;
      }
      result.minScore = Math.round(parsed);
      continue;
    }

    if (token === '--api' || token === '--api-url' || token.startsWith('--api=') || token.startsWith('--api-url=')) {
      const rawVal = token.includes('=') ? token.slice(token.indexOf('=') + 1) : argv[++i];
      if (!rawVal || !/^https?:\/\//i.test(rawVal)) {
        result.error = `Invalid --api URL "${rawVal ?? ''}". Expected an http:// or https:// origin.`;
        return result;
      }
      result.apiUrl = rawVal.replace(/\/+$/, '');
      continue;
    }

    if (token === '--summary-file' || token.startsWith('--summary-file=')) {
      const rawVal = token.includes('=') ? token.slice(token.indexOf('=') + 1) : argv[++i];
      if (!rawVal) {
        result.error = 'Missing file path for --summary-file.';
        return result;
      }
      result.summaryFile = rawVal;
      continue;
    }

    if (token.startsWith('-')) {
      result.error = `Unknown option "${token}". Run with --help to see supported flags.`;
      return result;
    }

    if (!result.url) {
      result.url = token.trim();
    } else {
      result.error = `Unexpected extra argument "${token}". Provide a single target URL.`;
      return result;
    }
  }

  if (!result.url) {
    result.error = 'Target URL is required. Usage: complypulse <url> [--min-score 80] [--json]';
  }

  return result;
}

/**
 * Builds copy-paste Markdown for the live ComplyPulse SVG compliance shield badge.
 */
export function buildBadgeMarkdown(hostname, reportUrl, apiBase = DEFAULT_API_BASE) {
  const cleanApi = apiBase.replace(/\/+$/, '');
  const badgeUrl = `${cleanApi}/api/badge?domain=${encodeURIComponent(hostname)}`;
  return `[![ComplyPulse Compliance Score](${badgeUrl})](${reportUrl})`;
}

/**
 * Renders an ASCII progress bar for a 0..100 score.
 */
export function renderBar(score, width = 20) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  const filled = Math.round((clamped / 100) * width);
  return `[${'#'.repeat(filled)}${'-'.repeat(width - filled)}]`;
}

function makeColorizer(enabled) {
  if (!enabled) {
    return {
      bold: (s) => s,
      dim: (s) => s,
      green: (s) => s,
      yellow: (s) => s,
      red: (s) => s,
      orange: (s) => s,
      cyan: (s) => s,
    };
  }
  return {
    bold: (s) => `\x1b[1m${s}\x1b[0m`,
    dim: (s) => `\x1b[2m${s}\x1b[0m`,
    green: (s) => `\x1b[32m${s}\x1b[0m`,
    yellow: (s) => `\x1b[33m${s}\x1b[0m`,
    red: (s) => `\x1b[31m${s}\x1b[0m`,
    orange: (s) => `\x1b[38;5;202m${s}\x1b[0m`,
    cyan: (s) => `\x1b[36m${s}\x1b[0m`,
  };
}

function colorForScore(score, c) {
  if (score >= 80) return c.green;
  if (score >= 60) return c.yellow;
  return c.red;
}

function severityTag(severity, c) {
  const upper = String(severity || 'info').toUpperCase();
  if (upper === 'CRITICAL') return c.red('[CRIT]');
  if (upper === 'HIGH') return c.orange('[HIGH]');
  if (upper === 'MEDIUM') return c.yellow('[MED ]');
  return c.dim('[LOW ]');
}

/**
 * Normalizes /api/scan JSON response into a consistent scorecard structure.
 */
export function normalizeScanResponse(data, apiBase = DEFAULT_API_BASE) {
  const cleanApi = apiBase.replace(/\/+$/, '');
  const payload = data?.audit?.payload ?? {};
  const hostname = data?.audit?.hostname ?? payload.hostname ?? 'unknown-domain';
  const slug = data?.slug ?? data?.auditId ?? data?.audit?.id ?? '';
  const relativeReportUrl = data?.reportUrl || (slug ? `/r/${slug}` : '/');
  const reportUrl = /^https?:\/\//i.test(relativeReportUrl)
    ? relativeReportUrl
    : `${cleanApi}${relativeReportUrl.startsWith('/') ? '' : '/'}${relativeReportUrl}`;
  const overallScore = Number(data?.overallScore ?? payload.overallScore ?? 0);
  const grade = String(data?.grade ?? payload.grade ?? 'F');
  const scores = {
    privacy: Number(payload?.scores?.privacy ?? data?.audit?.privacyScore ?? 0),
    accessibility: Number(payload?.scores?.accessibility ?? data?.audit?.accessibilityScore ?? 0),
    emailAuth: Number(payload?.scores?.emailAuth ?? data?.audit?.emailAuthScore ?? 0),
    security: Number(payload?.scores?.security ?? data?.audit?.securityScore ?? 0),
  };
  const findings = Array.isArray(payload?.findings) ? payload.findings : [];
  const wafChallengeDetected = Boolean(
    payload?.wafChallengeDetected ?? data?.audit?.wafChallengeDetected ?? false,
  );
  const badgeUrl = `${cleanApi}/api/badge?domain=${encodeURIComponent(hostname)}`;
  const badgeMarkdown = buildBadgeMarkdown(hostname, reportUrl, cleanApi);

  return {
    hostname,
    slug,
    overallScore,
    grade,
    scores,
    findings,
    wafChallengeDetected,
    reportUrl,
    badgeUrl,
    badgeMarkdown,
  };
}

/**
 * Formats the crisp 4-pillar CP-4 terminal scorecard.
 */
export function formatTerminalScorecard(summary, options = {}) {
  const { minScore = null, warnOnly = false, useColor = false } = options;
  const c = makeColorizer(useColor);
  const scorePaint = colorForScore(summary.overallScore, c);

  const pillars = [
    { label: 'Privacy & Consent v2', score: summary.scores.privacy },
    { label: 'EAA 2025 / WCAG 2.2 ', score: summary.scores.accessibility },
    { label: 'Email Auth (DNS)    ', score: summary.scores.emailAuth },
    { label: 'Security & Live TLS ', score: summary.scores.security },
  ];

  const lines = [
    c.dim('================================================================'),
    `${c.bold(c.orange('COMPLYPULSE CP-4 AUDIT'))} · ${c.bold(summary.hostname)}`,
    c.dim('================================================================'),
    `OVERALL SCORE : ${c.bold(scorePaint(`${summary.overallScore}/100 (GRADE ${summary.grade})`))}`,
  ];

  if (summary.wafChallengeDetected) {
    lines.push(
      c.yellow('WAF NOTICE    : HTML blocked by bot challenge; DNS Email Auth, TLS & Headers completed.'),
    );
  }

  lines.push('', c.bold('PILLAR BREAKDOWN'));
  for (const pillar of pillars) {
    const paint = colorForScore(pillar.score, c);
    const paddedScore = String(pillar.score).padStart(3, ' ');
    lines.push(`  ${pillar.label}  ${paint(renderBar(pillar.score))}  ${paint(`${paddedScore}/100`)}`);
  }

  const topFindings = summary.findings.slice(0, 5);
  lines.push('', c.bold(`TOP FINDINGS (${summary.findings.length} total)`));
  if (topFindings.length === 0) {
    lines.push(`  ${c.green('[PASS]')} No critical or high compliance defects detected.`);
  } else {
    for (const finding of topFindings) {
      lines.push(`  ${severityTag(finding.severity, c)} ${finding.title}`);
    }
  }

  lines.push(
    '',
    `${c.bold('REPORT URL')}    : ${c.cyan(summary.reportUrl)}`,
    `${c.bold('README BADGE')}  : ${summary.badgeMarkdown}`,
  );

  if (minScore !== null) {
    const passed = summary.overallScore >= minScore;
    if (passed) {
      lines.push(`${c.bold('GATE CHECK')}    : ${c.green(`PASS (${summary.overallScore} >= ${minScore})`)}`);
    } else if (warnOnly) {
      lines.push(
        `${c.bold('GATE CHECK')}    : ${c.yellow(`WARN (${summary.overallScore} < ${minScore}, --warn-only enabled)`)}`,
      );
    } else {
      lines.push(`${c.bold('GATE CHECK')}    : ${c.red(`FAIL (${summary.overallScore} < ${minScore})`)}`);
    }
  }

  lines.push(c.dim('================================================================'));
  return lines.join('\n');
}

/**
 * Formats a rich GitHub-Flavored Markdown report suitable for $GITHUB_STEP_SUMMARY.
 */
export function formatGitHubSummaryMarkdown(summary, options = {}) {
  const { minScore = null, warnOnly = false } = options;
  const passed = minScore === null ? true : summary.overallScore >= minScore;
  const statusBadge =
    minScore === null
      ? 'Completed'
      : passed
        ? `PASS (>= ${minScore})`
        : warnOnly
          ? `WARN (< ${minScore})`
          : `FAIL (< ${minScore})`;

  const lines = [
    `## ComplyPulse EU Compliance Audit: \`${summary.hostname}\``,
    '',
    summary.badgeMarkdown,
    '',
    `**Overall Score:** **${summary.overallScore}/100 (Grade ${summary.grade})** · **Gate:** \`${statusBadge}\` · **[Open Full Report](${summary.reportUrl})**`,
    '',
    '| Compliance Pillar | Score | Status |',
    '|---|---:|---|',
    `| GDPR Privacy & Consent Mode v2 | ${summary.scores.privacy}/100 | ${summary.scores.privacy >= 80 ? 'Pass' : summary.scores.privacy >= 60 ? 'Warn' : 'Action Needed'} |`,
    `| EAA 2025 & WCAG 2.2 AA | ${summary.scores.accessibility}/100 | ${summary.scores.accessibility >= 80 ? 'Pass' : summary.scores.accessibility >= 60 ? 'Warn' : 'Action Needed'} |`,
    `| Email Auth (SPF/DMARC/DKIM/MTA-STS) | ${summary.scores.emailAuth}/100 | ${summary.scores.emailAuth >= 80 ? 'Pass' : summary.scores.emailAuth >= 60 ? 'Warn' : 'Action Needed'} |`,
    `| OWASP Security Headers & Live TLS | ${summary.scores.security}/100 | ${summary.scores.security >= 80 ? 'Pass' : summary.scores.security >= 60 ? 'Warn' : 'Action Needed'} |`,
    '',
  ];

  const topFindings = summary.findings.slice(0, 6);
  if (topFindings.length > 0) {
    lines.push('### Top Findings', '', '| Severity | Pillar | Finding |', '|---|---|---|');
    for (const f of topFindings) {
      const safeTitle = String(f.title || '').replace(/\|/g, '\\|');
      lines.push(`| **${String(f.severity || '').toUpperCase()}** | \`${f.pillar}\` | ${safeTitle} |`);
    }
    lines.push('');
  }

  lines.push(
    '### Embed Live Badge in README',
    '```markdown',
    summary.badgeMarkdown,
    '```',
    '',
    `> Powered by [ComplyPulse](${summary.reportUrl}) — free 4-pillar GDPR, EAA 2025, DMARC/SPF & TLS compliance scanner.`,
  );

  return lines.join('\n');
}

/**
 * Runs the ComplyPulse CLI workflow and returns an exit code (0 = pass, 1 = gate/runtime fail, 2 = CLI usage error).
 */
export async function runCli(argv, deps = {}) {
  const fetchFn = deps.fetchFn ?? globalThis.fetch;
  const stdout = deps.stdout ?? ((line) => process.stdout.write(`${line}\n`));
  const stderr = deps.stderr ?? ((line) => process.stderr.write(`${line}\n`));
  const env = deps.env ?? process.env;
  const appendFile = deps.appendFile ?? ((filePath, content) => fs.appendFileSync(filePath, content, 'utf8'));

  const parsed = parseArgs(argv);

  if (parsed.help) {
    stdout(HELP_TEXT.trimEnd());
    return 0;
  }

  if (parsed.version) {
    stdout(`complypulse v${CLI_VERSION}`);
    return 0;
  }

  if (parsed.error) {
    stderr(`Error: ${parsed.error}`);
    return 2;
  }

  const apiBase =
    parsed.apiUrl !== DEFAULT_API_BASE
      ? parsed.apiUrl
      : (env.COMPLYPULSE_API_URL || DEFAULT_API_BASE).replace(/\/+$/, '');

  let response;
  try {
    response = await fetchFn(`${apiBase}/api/scan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': `complypulse-cli/${CLI_VERSION}`,
      },
      body: JSON.stringify({ url: parsed.url }),
    });
  } catch (err) {
    stderr(`Network error calling ${apiBase}/api/scan: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }

  let data;
  try {
    data = await response.json();
  } catch {
    stderr(`Unexpected non-JSON response (HTTP ${response.status}) from ${apiBase}/api/scan.`);
    return 1;
  }

  if (!response.ok || data?.ok === false) {
    const apiErr = data?.error || `HTTP ${response.status} from ComplyPulse scan API`;
    stderr(`Scan failed: ${apiErr}`);
    return 1;
  }

  const summary = normalizeScanResponse(data, apiBase);
  const passed = parsed.minScore === null ? true : summary.overallScore >= parsed.minScore;

  const summaryTarget =
    parsed.summaryFile || (parsed.githubSummary && env.GITHUB_STEP_SUMMARY ? env.GITHUB_STEP_SUMMARY : null);

  if (summaryTarget) {
    const md = formatGitHubSummaryMarkdown(summary, {
      minScore: parsed.minScore,
      warnOnly: parsed.warnOnly,
    });
    appendFile(summaryTarget, `${md}\n`);
  }

  if (parsed.json) {
    stdout(
      JSON.stringify(
        {
          ok: true,
          passed,
          minScore: parsed.minScore,
          hostname: summary.hostname,
          slug: summary.slug,
          overallScore: summary.overallScore,
          grade: summary.grade,
          wafChallengeDetected: summary.wafChallengeDetected,
          scores: summary.scores,
          findingsCount: summary.findings.length,
          topFindings: summary.findings.slice(0, 6).map((f) => ({
            id: f.id,
            pillar: f.pillar,
            severity: f.severity,
            title: f.title,
          })),
          reportUrl: summary.reportUrl,
          badgeUrl: summary.badgeUrl,
          badgeMarkdown: summary.badgeMarkdown,
        },
        null,
        2,
      ),
    );
  } else {
    const useColor = !parsed.noColor && !env.NO_COLOR && Boolean(process.stdout?.isTTY);
    stdout(
      formatTerminalScorecard(summary, {
        minScore: parsed.minScore,
        warnOnly: parsed.warnOnly,
        useColor,
      }),
    );
  }

  if (!passed && !parsed.warnOnly) {
    return 1;
  }

  return 0;
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    const invokedUrl = pathToFileURL(fs.realpathSync(process.argv[1])).href;
    const selfUrl = pathToFileURL(fs.realpathSync(fileURLToPath(import.meta.url))).href;
    return invokedUrl === selfUrl;
  } catch {
    return pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
  }
}

if (isDirectExecution()) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
