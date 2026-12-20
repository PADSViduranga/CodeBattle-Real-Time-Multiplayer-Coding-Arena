import type { TestCase } from "../sandbox/judge";
import type { LanguageId } from "../sandbox/languages";

export interface Problem {
  id: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  description: string;
  examples: TestCase[];   // shown to players
  tests: TestCase[];      // used for judging (includes hidden cases)
  starterCode: Record<LanguageId, string>;
}

const READ_INPUT_JS = "const input = require('fs').readFileSync(0, 'utf8').trim();\n";

export const PROBLEMS: Problem[] = [
  {
    id: "sum-two",
    title: "Sum of Two Numbers",
    difficulty: "easy",
    description: "Read two integers a and b separated by a space. Print a + b.",
    examples: [{ input: "2 3\n", expectedOutput: "5" }],
    tests: [
      { input: "2 3\n", expectedOutput: "5" },
      { input: "10 -4\n", expectedOutput: "6" },
      { input: "1000000 1000000\n", expectedOutput: "2000000" },
      { input: "0 0\n", expectedOutput: "0" },
    ],
    starterCode: {
      python: "a, b = map(int, input().split())\n# your code here\n",
      javascript: READ_INPUT_JS + "// your code here\n",
    },
  },
  {
    id: "reverse-string",
    title: "Reverse a String",
    difficulty: "easy",
    description: "Read one line of text. Print it reversed.",
    examples: [{ input: "hello\n", expectedOutput: "olleh" }],
    tests: [
      { input: "hello\n", expectedOutput: "olleh" },
      { input: "Code Battle\n", expectedOutput: "elttaB edoC" },
      { input: "a\n", expectedOutput: "a" },
      { input: "racecar\n", expectedOutput: "racecar" },
    ],
    starterCode: {
      python: "s = input()\n# your code here\n",
      javascript: READ_INPUT_JS + "// your code here\n",
    },
  },
  {
    id: "count-vowels",
    title: "Count Vowels",
    difficulty: "easy",
    description: "Read one line of text. Print how many vowels (a, e, i, o, u, upper or lower case) it contains.",
    examples: [{ input: "hello world\n", expectedOutput: "3" }],
    tests: [
      { input: "hello world\n", expectedOutput: "3" },
      { input: "AEIOU xyz\n", expectedOutput: "5" },
      { input: "rhythm\n", expectedOutput: "0" },
      { input: "Programming Is Fun\n", expectedOutput: "5" },
    ],
    starterCode: {
      python: "s = input()\n# your code here\n",
      javascript: READ_INPUT_JS + "// your code here\n",
    },
  },
];

export const getProblem = (id: string) => PROBLEMS.find((p) => p.id === id);

export const getRandomProblem = () => PROBLEMS[Math.floor(Math.random() * PROBLEMS.length)];

// What players are allowed to see (no hidden tests)
export const toPublicProblem = (p: Problem) => ({
  id: p.id,
  title: p.title,
  difficulty: p.difficulty,
  description: p.description,
  examples: p.examples,
  starterCode: p.starterCode,
});
