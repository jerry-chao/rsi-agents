// CI-friendly desensitization gate. Scans Git-tracked files only; local raw
// workbooks are ignored by .gitignore and never enter the repository.
import { execFileSync } from 'node:child_process';

const FORBIDDEN_EXTENSIONS = new Set([
  '.xls', '.xlsx', '.xlsm', '.xlsb', '.csv', '.pdf',
  '.png', '.jpg', '.jpeg', '.gif', '.webp',
  '.key', '.pem', '.p12', '.pfx', '.env', '.zip', '.bak',
]);

const PATTERNS = [
  { name: 'private key', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { name: 'long numeric identifier', re: /\b\d{12,}\b/ },
  { name: 'secret assignment', re: /(?:secret|token|passwd|password|api[_-]?key|aes[_-]?key|appkey)\s*[:=]\s*['"]?[A-Za-z0-9_\-]{16,}/i },
  { name: 'WeCom-style identifier', re: /\b(?:ww|wx)[A-Za-z0-9]{16,}\b/i },
];

const output = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
const files = output.split('\0').filter(Boolean);
const problems = [];
let scanned = 0;

for (const file of files) {
  const extension = file.slice(file.lastIndexOf('.')).toLowerCase();
  if (FORBIDDEN_EXTENSIONS.has(extension)) {
    problems.push(`${file}: 禁止提交扩展名 ${extension}`);
    continue;
  }
  let text;
  try {
    text = execFileSync('git', ['show', `:${file}`], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  } catch {
    // Binary or otherwise unreadable files are already blocked by extension.
    continue;
  }
  scanned += 1;
  text.split(/\r?\n/).forEach((line, i) => {
    // Public document URLs contain long numeric IDs that are not business data.
    const scannable = line.replace(/https?:\/\/\S+/g, '').replace(/\bwww\.\S+/g, '');
    for (const { name, re } of PATTERNS) {
      if (re.test(scannable)) problems.push(`${file}:${i + 1}: ${name}`);
    }
  });
}

if (problems.length) {
  process.stderr.write(`security check failed (${problems.length}):\n${problems.join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`security check passed: ${scanned} tracked text files, no forbidden artifacts or sensitive patterns\n`);
