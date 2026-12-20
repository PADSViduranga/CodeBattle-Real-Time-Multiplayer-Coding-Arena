import { judge, type TestCase } from "../sandbox/judge";
import type { LanguageId } from "../sandbox/languages";

// Problem: read two numbers, print their sum
const tests: TestCase[] = [
  { input: "2 3\n", expectedOutput: "5" },
  { input: "10 -4\n", expectedOutput: "6" },
  { input: "1000000 1000000\n", expectedOutput: "2000000" },
];

const cases: { label: string; language: LanguageId; code: string }[] = [
  { label: "Python - correct", language: "python",
    code: "a, b = map(int, input().split())\nprint(a + b)" },
  { label: "JavaScript - correct", language: "javascript",
    code: "const [a, b] = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconsole.log(a + b);" },
  { label: "Python - wrong answer", language: "python",
    code: "a, b = map(int, input().split())\nprint(a * b)" },
  { label: "Python - infinite loop", language: "python",
    code: "while True:\n    pass" },
  { label: "Python - tries internet", language: "python",
    code: "import urllib.request\nurllib.request.urlopen('http://example.com', timeout=2)\nprint(5)" },
  { label: "Python - eats 512MB RAM", language: "python",
    code: "x = bytearray(512 * 1024 * 1024)\nprint(5)" },
  { label: "Python - writes to system", language: "python",
    code: "open('/etc/hacked', 'w').write('x')\nprint(5)" },
];

async function main() {
  for (const c of cases) {
    const r = await judge(c.language, c.code, tests);
    const last = r.results[r.results.length - 1];
    console.log(
      `${c.label.padEnd(28)} → ${r.passed}/${r.total} passed | ${r.verdict.padEnd(21)} | ${last.durationMs}ms`
    );
  }
}

main();
