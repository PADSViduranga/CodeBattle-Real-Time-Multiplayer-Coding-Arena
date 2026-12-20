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
