import { judge, type TestCase } from "../sandbox/judge";
import type { LanguageId } from "../sandbox/languages";

// Problem: read two numbers, print their sum
const tests: TestCase[] = [
  { input: "2 3\n", expectedOutput: "5" },
  { input: "10 -4\n", expectedOutput: "6" },
  { input: "1000000 1000000\n", expectedOutput: "2000000" },
];

const JAVA_OK =
  "import java.util.*;\npublic class Main {\n  public static void main(String[] a) {\n    Scanner s = new Scanner(System.in);\n    System.out.println(s.nextLong() + s.nextLong());\n  }\n}";
const CPP_OK =
  "#include <bits/stdc++.h>\nint main() { long long a, b; std::cin >> a >> b; std::cout << a + b << std::endl; }";

const cases: { label: string; language: LanguageId; code: string }[] = [
  { label: "Python - correct", language: "python", code: "a, b = map(int, input().split())\nprint(a + b)" },
  { label: "JavaScript - correct", language: "javascript",
    code: "const [a, b] = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconsole.log(a + b);" },
  { label: "Java - correct", language: "java", code: JAVA_OK },
  { label: "C++ - correct", language: "cpp", code: CPP_OK },
  { label: "Java - compile error", language: "java", code: "public class Main { oops }" },
  { label: "C++ - compile error", language: "cpp", code: "int main() { return x; }" },
  { label: "C++ - infinite loop", language: "cpp", code: "int main() { while (true) {} }" },
  { label: "Python - wrong answer", language: "python", code: "a, b = map(int, input().split())\nprint(a * b)" },
  { label: "Python - tries internet", language: "python",
    code: "import urllib.request\nurllib.request.urlopen('http://example.com', timeout=2)\nprint(5)" },
];

async function main() {
  for (const c of cases) {
    const r = await judge(c.language, c.code, tests);
    const last = r.results[r.results.length - 1];
    console.log(
      `${c.label.padEnd(26)} → ${r.passed}/${r.total} | ${r.verdict.padEnd(21)} | ${last.durationMs}ms`
    );
  }
}

main();
