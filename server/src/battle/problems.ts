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

// Same input-reading skeleton for every problem
const STARTER: Record<LanguageId, string> = {
  python: "import sys\n\ndata = sys.stdin.read().split()\n# your code here\n",
  javascript: "const data = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/);\n// your code here\n",
  java:
    "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // your code here\n    }\n}\n",
  cpp:
    "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // your code here\n    return 0;\n}\n",
};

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
    starterCode: STARTER,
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
    starterCode: STARTER,
  },
  {
    id: "count-vowels",
    title: "Count Vowels",
    difficulty: "easy",
    description:
      "Read one line of text. Print how many vowels (a, e, i, o, u, upper or lower case) it contains.",
    examples: [{ input: "hello world\n", expectedOutput: "3" }],
    tests: [
      { input: "hello world\n", expectedOutput: "3" },
      { input: "AEIOU xyz\n", expectedOutput: "5" },
      { input: "rhythm\n", expectedOutput: "0" },
      { input: "Programming Is Fun\n", expectedOutput: "5" },
    ],
    starterCode: STARTER,
  },
  {
    id: "fizzbuzz",
    title: "FizzBuzz",
    difficulty: "easy",
    description:
      "Read an integer n. For each number from 1 to n, print it on its own line — but print \"Fizz\" for multiples of 3, \"Buzz\" for multiples of 5, and \"FizzBuzz\" for multiples of both.",
    examples: [{ input: "5\n", expectedOutput: "1\n2\nFizz\n4\nBuzz" }],
    tests: [
      { input: "5\n", expectedOutput: "1\n2\nFizz\n4\nBuzz" },
      { input: "1\n", expectedOutput: "1" },
      { input: "3\n", expectedOutput: "1\n2\nFizz" },
      {
        input: "15\n",
        expectedOutput: "1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz",
      },
    ],
    starterCode: STARTER,
  },
  {
    id: "is-palindrome",
    title: "Palindrome Check",
    difficulty: "easy",
    description:
      "Read a single lowercase word. Print YES if it reads the same forwards and backwards, otherwise print NO.",
    examples: [{ input: "racecar\n", expectedOutput: "YES" }],
    tests: [
      { input: "racecar\n", expectedOutput: "YES" },
      { input: "hello\n", expectedOutput: "NO" },
      { input: "a\n", expectedOutput: "YES" },
      { input: "abba\n", expectedOutput: "YES" },
      { input: "abca\n", expectedOutput: "NO" },
    ],
    starterCode: STARTER,
  },
  {
    id: "max-number",
    title: "Largest Number",
    difficulty: "easy",
    description:
      "The first line contains n. The second line contains n integers separated by spaces. Print the largest one.",
    examples: [{ input: "5\n3 9 -2 7 4\n", expectedOutput: "9" }],
    tests: [
      { input: "5\n3 9 -2 7 4\n", expectedOutput: "9" },
      { input: "1\n-5\n", expectedOutput: "-5" },
      { input: "4\n-1 -8 -3 -2\n", expectedOutput: "-1" },
      { input: "6\n100 200 300 300 50 1\n", expectedOutput: "300" },
    ],
    starterCode: STARTER,
  },
];

// What players are allowed to see (no hidden tests)
export const toPublicProblem = (p: Problem) => ({
  id: p.id,
  title: p.title,
  difficulty: p.difficulty,
  description: p.description,
  examples: p.examples,
  starterCode: p.starterCode,
});
