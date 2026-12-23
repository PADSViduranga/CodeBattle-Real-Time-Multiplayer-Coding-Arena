import type { TestCase } from "../sandbox/judge";
import type { LanguageId } from "../sandbox/languages";
import { EASY_HINTS } from "./hints";
import { LEVEL_PROBLEMS } from "./levelProblems";
import { publicContent, type QuestionContent } from "./questionKinds";

export interface Problem {
  id: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  description: string;
  examples: TestCase[];   // shown to players
  tests: TestCase[];      // used for judging (includes hidden cases)
  starterCode: Record<LanguageId, string>;
  hints: string[];        // given one at a time, only to the player who asks
}

// Same input-reading skeleton for every problem
export const STARTER: Record<LanguageId, string> = {
  python: "import sys\n\ndata = sys.stdin.read().split()\n# your code here\n",
  javascript: "const data = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/);\n// your code here\n",
  java:
    "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // your code here\n    }\n}\n",
  cpp:
    "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // your code here\n    return 0;\n}\n",
};

// "3 x 1 = 3" ... "3 x 10 = 30"
const timesTable = (n: number) =>
  Array.from({ length: 10 }, (_, i) => `${n} x ${i + 1} = ${n * (i + 1)}`).join("\n");

const EASY_PROBLEMS: Omit<Problem, "hints">[] = [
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
  {
    id: "even-or-odd",
    title: "Even or Odd",
    difficulty: "easy",
    description: "Read an integer n. Print EVEN if it is even, otherwise print ODD.",
    examples: [{ input: "4\n", expectedOutput: "EVEN" }],
    tests: [
      { input: "4\n", expectedOutput: "EVEN" },
      { input: "7\n", expectedOutput: "ODD" },
      { input: "0\n", expectedOutput: "EVEN" },
      { input: "-3\n", expectedOutput: "ODD" },
    ],
    starterCode: STARTER,
  },
  {
    id: "factorial",
    title: "Factorial",
    difficulty: "easy",
    description: "Read an integer n (0 to 12). Print n! (n factorial). Remember that 0! is 1.",
    examples: [{ input: "5\n", expectedOutput: "120" }],
    tests: [
      { input: "5\n", expectedOutput: "120" },
      { input: "0\n", expectedOutput: "1" },
      { input: "1\n", expectedOutput: "1" },
      { input: "12\n", expectedOutput: "479001600" },
    ],
    starterCode: STARTER,
  },
  {
    id: "sum-of-digits",
    title: "Sum of Digits",
    difficulty: "easy",
    description: "Read a non-negative integer. Print the sum of its digits.",
    examples: [{ input: "1234\n", expectedOutput: "10" }],
    tests: [
      { input: "1234\n", expectedOutput: "10" },
      { input: "0\n", expectedOutput: "0" },
      { input: "9\n", expectedOutput: "9" },
      { input: "99999\n", expectedOutput: "45" },
    ],
    starterCode: STARTER,
  },
  {
    id: "count-words",
    title: "Count Words",
    difficulty: "easy",
    description: "Read one line of text. Print how many words it has. Words are separated by one or more spaces.",
    examples: [{ input: "hello world\n", expectedOutput: "2" }],
    tests: [
      { input: "hello world\n", expectedOutput: "2" },
      { input: "  spaced   out words \n", expectedOutput: "3" },
      { input: "one\n", expectedOutput: "1" },
      { input: "the quick brown fox jumps\n", expectedOutput: "5" },
    ],
    starterCode: STARTER,
  },
  {
    id: "biggest-gap",
    title: "Biggest Gap",
    difficulty: "easy",
    description: "The first line contains n. The second line contains n integers. Print the largest number minus the smallest number.",
    examples: [{ input: "5\n3 9 -2 7 4\n", expectedOutput: "11" }],
    tests: [
      { input: "5\n3 9 -2 7 4\n", expectedOutput: "11" },
      { input: "1\n5\n", expectedOutput: "0" },
      { input: "3\n-1 -1 -1\n", expectedOutput: "0" },
      { input: "4\n100 -100 50 0\n", expectedOutput: "200" },
    ],
    starterCode: STARTER,
  },
  {
    id: "sum-of-list",
    title: "Add Them Up",
    difficulty: "easy",
    description: "The first line contains n. The second line contains n integers. Print their sum.",
    examples: [{ input: "4\n1 2 3 4\n", expectedOutput: "10" }],
    tests: [
      { input: "4\n1 2 3 4\n", expectedOutput: "10" },
      { input: "1\n-5\n", expectedOutput: "-5" },
      { input: "3\n0 0 0\n", expectedOutput: "0" },
      { input: "5\n100 200 300 -50 -50\n", expectedOutput: "500" },
    ],
    starterCode: STARTER,
  },
  {
    id: "title-case",
    title: "Title Case",
    difficulty: "easy",
    description: "Read one line of lowercase words separated by single spaces. Print it with the first letter of every word in uppercase.",
    examples: [{ input: "hello world\n", expectedOutput: "Hello World" }],
    tests: [
      { input: "hello world\n", expectedOutput: "Hello World" },
      { input: "code battle is fun\n", expectedOutput: "Code Battle Is Fun" },
      { input: "a\n", expectedOutput: "A" },
      { input: "python\n", expectedOutput: "Python" },
    ],
    starterCode: STARTER,
  },
  {
    id: "times-table",
    title: "Times Table",
    difficulty: "easy",
    description: "Read an integer n. Print its times table from 1 to 10, one line each, in the format: n x i = result",
    examples: [{ input: "3\n", expectedOutput: timesTable(3) }],
    tests: [
      { input: "3\n", expectedOutput: timesTable(3) },
      { input: "7\n", expectedOutput: timesTable(7) },
      { input: "1\n", expectedOutput: timesTable(1) },
      { input: "12\n", expectedOutput: timesTable(12) },
    ],
    starterCode: STARTER,
  },
  {
    id: "is-prime",
    title: "Prime or Not",
    difficulty: "easy",
    description: "Read an integer n (1 or more). Print YES if n is a prime number, otherwise print NO.",
    examples: [{ input: "7\n", expectedOutput: "YES" }],
    tests: [
      { input: "7\n", expectedOutput: "YES" },
      { input: "1\n", expectedOutput: "NO" },
      { input: "2\n", expectedOutput: "YES" },
      { input: "97\n", expectedOutput: "YES" },
      { input: "100\n", expectedOutput: "NO" },
    ],
    starterCode: STARTER,
  },
  {
    id: "count-letter",
    title: "Count a Letter",
    difficulty: "easy",
    description: "The first line is a word. The second line is a single letter. Print how many times that letter appears in the word (case-sensitive).",
    examples: [{ input: "banana\na\n", expectedOutput: "3" }],
    tests: [
      { input: "banana\na\n", expectedOutput: "3" },
      { input: "hello\nz\n", expectedOutput: "0" },
      { input: "Mississippi\ns\n", expectedOutput: "4" },
      { input: "aaaa\na\n", expectedOutput: "4" },
    ],
    starterCode: STARTER,
  },
  {
    id: "fibonacci",
    title: "Fibonacci",
    difficulty: "easy",
    description: "Read an integer n (0 to 30). Print the n-th Fibonacci number, where F(0) = 0, F(1) = 1 and F(n) = F(n-1) + F(n-2).",
    examples: [{ input: "10\n", expectedOutput: "55" }],
    tests: [
      { input: "0\n", expectedOutput: "0" },
      { input: "1\n", expectedOutput: "1" },
      { input: "10\n", expectedOutput: "55" },
      { input: "30\n", expectedOutput: "832040" },
    ],
    starterCode: STARTER,
  },
];

export const PROBLEMS: Problem[] = [
  ...EASY_PROBLEMS.map((p) => ({ ...p, hints: EASY_HINTS[p.id] ?? [] })),
  ...LEVEL_PROBLEMS.map((p) => ({ ...p, starterCode: STARTER })),
];

// What players are allowed to see (no hidden tests, no answers)
export const toPublicProblem = (p: Problem & { kind?: string; content?: QuestionContent }) => ({
  id: p.id,
  kind: p.kind ?? "code",
  title: p.title,
  difficulty: p.difficulty,
  description: p.description,
  examples: p.examples,
  starterCode: p.starterCode,
  content: publicContent(p.kind ?? "code", p.content ?? {}),
});
