#!/usr/bin/env node
// Denies the first `git commit` that carries code changes, injecting the
// active comment rules as the denial reason, then allows the retry.
// The rules ride in the denial because Claude skims skills about comments,
// but can't skim past what blocks the command it just ran.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const RULES_FILENAME = 'comment-rules.md';
// Only git's global options may sit between `git` and `commit`, so
// `git push origin main # commit` doesn't match.
const GIT_COMMIT = /(?:^|[;&|(]\s*)git\s+(?:-\S+\s+(?:[^-\s]\S*\s+)?)*commit(?![-\w.])/;
// Docs, data, and generated files; anything else counts as code, so
// unknown languages get swept rather than escape.
const NON_CODE = new Set([
  'md', 'mdx', 'txt', 'json', 'lock', 'csv', 'tsv',
  'po', 'pot', 'mo', 'map', 'pdf',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'ico', 'svg',
  'woff', 'woff2', 'ttf', 'otf', 'eot',
]);
const ALLOW_LIST = /<!--\s*allow-list\s*=\s*"([^"]+)"\s*-->/i;

const payload = await readPayload();
if (payload?.tool_name !== 'Bash') process.exit(0);

const command = payload.tool_input?.command;
if (typeof command !== 'string' || !GIT_COMMIT.test(command)) process.exit(0);

const cwd = typeof payload.cwd === 'string' && payload.cwd ? payload.cwd : process.cwd();
const [repoRoot] = gitLines(cwd, ['rev-parse', '--show-toplevel']);
if (!repoRoot) process.exit(0);

// One marker per session and clone, so parallel clones sweep separately.
const repoKey = createHash('sha1').update(repoRoot).digest('hex').slice(0, 8);
const marker = path.join(
  os.tmpdir(),
  `tame-claude-comments-${payload.session_id ?? 'no-session'}-${repoKey}`,
);

if (fs.existsSync(marker)) {
  try {
    fs.unlinkSync(marker);
  } catch {}
  process.exit(0);
}

const rules = readRules(repoRoot);
if (!rules) process.exit(0);

// An allow-list in the rules file replaces the built-in non-code deny list:
// only the listed extensions count as code.
const allowMatch = rules.match(ALLOW_LIST);
const allowed = allowMatch
  ? new Set(allowMatch[1].split(/[,\s]+/).map((e) => e.replace(/^\./, '').toLowerCase()))
  : null;
const files = pendingFiles(repoRoot);
const hasCode = allowed
  ? files.some((f) => allowed.has(extension(f)))
  : files.some((f) => !NON_CODE.has(extension(f)));
if (!hasCode) process.exit(0);

// Fail open: an unwritable marker would deny every commit forever.
try {
  fs.writeFileSync(marker, '');
} catch {
  process.exit(0);
}

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason:
        'One moment: comment sweep before this commit. Re-read every comment in the ' +
        'diff you are about to commit against these rules, fix or delete the ones that ' +
        `fail, then retry the commit.\n\n${stripHtmlComments(rules)}`,
    },
  }),
);
process.exit(0);

// First match wins; an earlier file replaces the later ones.
function readRules(root) {
  const repoRules = path.join(root, '.claude', RULES_FILENAME);
  const candidates = [
    // A cloned repo could link its rules to a private file, such as an SSH key.
    ...(isLinked(root, repoRules) ? [] : [repoRules]),
    path.join(os.homedir(), '.claude', RULES_FILENAME),
    path.join(process.env.CLAUDE_PLUGIN_ROOT ?? '', RULES_FILENAME),
  ];
  for (const candidate of candidates) {
    try {
      const text = fs.readFileSync(candidate, 'utf8');
      if (text.trim()) return text;
    } catch {}
  }
  return null;
}

function isLinked(root, file) {
  try {
    return fs.realpathSync(file) !== path.join(fs.realpathSync(root), path.relative(root, file));
  } catch {
    return true;
  }
}

// `git add … && git commit` stages nothing until it runs; porcelain is the
// only view that sees those files.
function pendingFiles(root) {
  return gitLines(root, ['status', '--porcelain'])
    .map((line) => line.slice(3).trim())
    .map((p) => (p.includes(' -> ') ? p.slice(p.lastIndexOf(' -> ') + 4) : p))
    .map((p) => p.replace(/^"|"$/g, ''));
}

function extension(file) {
  const base = path.basename(file);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

function stripHtmlComments(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function gitLines(dir, args) {
  try {
    return execFileSync('git', args, {
      cwd: dir,
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split('\n')
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function readPayload() {
  let data = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) data += chunk;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}
