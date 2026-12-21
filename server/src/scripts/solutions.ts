// Correct Python solutions for every seeded problem (used by the test scripts)
export const SOLUTIONS: Record<string, string> = {
  "sum-two": "a, b = map(int, input().split())\nprint(a + b)",
  "reverse-string": "print(input()[::-1])",
  "count-vowels": "s = input()\nprint(sum(1 for c in s.lower() if c in 'aeiou'))",
  "fizzbuzz":
    "n = int(input())\nfor i in range(1, n + 1):\n    print('FizzBuzz' if i % 15 == 0 else 'Fizz' if i % 3 == 0 else 'Buzz' if i % 5 == 0 else i)",
  "is-palindrome": "s = input().strip()\nprint('YES' if s == s[::-1] else 'NO')",
  "max-number": "input()\nprint(max(map(int, input().split())))",
};

// Solutions for the 11 problems added with Marathon mode
Object.assign(SOLUTIONS, {
  "even-or-odd": `n = int(input())\nprint("EVEN" if n % 2 == 0 else "ODD")`,
  factorial: `import math\nprint(math.factorial(int(input())))`,
  "sum-of-digits": `print(sum(map(int, input().strip())))`,
  "count-words": `print(len(input().split()))`,
  "biggest-gap": `import sys\nd = sys.stdin.read().split()\nn = int(d[0])\nx = list(map(int, d[1:1 + n]))\nprint(max(x) - min(x))`,
  "sum-of-list": `import sys\nd = sys.stdin.read().split()\nn = int(d[0])\nprint(sum(map(int, d[1:1 + n])))`,
  "title-case": `print(" ".join(w[:1].upper() + w[1:] for w in input().strip().split(" ")))`,
  "times-table": `n = int(input())\nprint("\\n".join(f"{n} x {i} = {n * i}" for i in range(1, 11)))`,
  "is-prime": `n = int(input())\nprint("YES" if n > 1 and all(n % i for i in range(2, int(n ** 0.5) + 1)) else "NO")`,
  "count-letter": `w = input().strip()\nc = input().strip()\nprint(w.count(c))`,
  fibonacci: `n = int(input())\na, b = 0, 1\nfor _ in range(n):\n    a, b = b, a + b\nprint(a)`,
});
