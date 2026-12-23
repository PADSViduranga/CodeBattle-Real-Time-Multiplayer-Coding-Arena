// Correct Python solutions for every seeded problem (used by the test scripts)
import fs from "node:fs";
import path from "node:path";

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

// Solutions for the Intermediate and Advanced problems added in v2.1
Object.assign(SOLUTIONS, {
  "anagram-check": "a = input().strip()\nb = input().strip()\nprint('YES' if sorted(a) == sorted(b) else 'NO')",
  "second-largest": "import sys\nd = sys.stdin.read().split()\nn = int(d[0])\nv = sorted(set(map(int, d[1:1 + n])))\nprint(v[-2] if len(v) > 1 else 'NONE')",
  "run-length": "s = input().strip()\nout = []\ni = 0\nwhile i < len(s):\n    j = i\n    while j < len(s) and s[j] == s[i]:\n        j += 1\n    out.append(s[i] + str(j - i))\n    i = j\nprint(''.join(out))",
  "balanced-brackets": "s = input().strip()\npairs = {')': '(', ']': '[', '}': '{'}\nst = []\nok = True\nfor c in s:\n    if c in '([{':\n        st.append(c)\n    elif not st or st.pop() != pairs[c]:\n        ok = False\n        break\nprint('YES' if ok and not st else 'NO')",
  "caesar-cipher": "k = int(input())\ns = input()\nout = []\nfor c in s:\n    if c.islower():\n        out.append(chr((ord(c) - 97 + k) % 26 + 97))\n    elif c.isupper():\n        out.append(chr((ord(c) - 65 + k) % 26 + 65))\n    else:\n        out.append(c)\nprint(''.join(out))",
  "gcd-lcm": "import math\na, b = map(int, input().split())\ng = math.gcd(a, b)\nprint(g, a * b // g)",
  "binary-to-decimal": "print(int(input().strip(), 2))",
  "rotate-list": "import sys\nd = sys.stdin.read().split()\nn, k = int(d[0]), int(d[1])\nv = d[2:2 + n]\nk %= n\nprint(' '.join(v[n - k:] + v[:n - k]))",
  "most-frequent-letter": "from collections import Counter\nc = Counter(ch for ch in input() if ch != ' ')\nbest = min(c, key=lambda x: (-c[x], x))\nprint(best, c[best])",
  "roman-to-int": "v = {'I': 1, 'V': 5, 'X': 10, 'L': 50, 'C': 100, 'D': 500, 'M': 1000}\ns = input().strip()\nt = 0\nfor i, c in enumerate(s):\n    if i + 1 < len(s) and v[c] < v[s[i + 1]]:\n        t -= v[c]\n    else:\n        t += v[c]\nprint(t)",
  "matrix-transpose": "import sys\nd = sys.stdin.read().split()\nr, c = int(d[0]), int(d[1])\nm = [d[2 + i * c:2 + (i + 1) * c] for i in range(r)]\nfor j in range(c):\n    print(' '.join(m[i][j] for i in range(r)))",
  "two-sum": "import sys\nd = sys.stdin.read().split()\nn, t = int(d[0]), int(d[1])\nv = list(map(int, d[2:2 + n]))\nseen = {}\nfor i, x in enumerate(v):\n    if t - x in seen:\n        print(seen[t - x], i)\n        break\n    seen.setdefault(x, i)",
  "longest-unique-substring": "s = input().strip()\nlast = {}\nstart = best = 0\nfor i, c in enumerate(s):\n    if c in last and last[c] >= start:\n        start = last[c] + 1\n    last[c] = i\n    best = max(best, i - start + 1)\nprint(best)",
  "merge-intervals": "import sys\nd = list(map(int, sys.stdin.read().split()))\nn = d[0]\niv = sorted((d[1 + 2 * i], d[2 + 2 * i]) for i in range(n))\nout = []\nfor s, e in iv:\n    if out and s <= out[-1][1]:\n        out[-1][1] = max(out[-1][1], e)\n    else:\n        out.append([s, e])\nprint('\\n'.join(f'{s} {e}' for s, e in out))",
  "spiral-matrix": "import sys\nd = sys.stdin.read().split()\nr, c = int(d[0]), int(d[1])\nm = [d[2 + i * c:2 + (i + 1) * c] for i in range(r)]\nout = []\ntop, bot, left, right = 0, r - 1, 0, c - 1\nwhile top <= bot and left <= right:\n    for j in range(left, right + 1):\n        out.append(m[top][j])\n    for i in range(top + 1, bot + 1):\n        out.append(m[i][right])\n    if top < bot:\n        for j in range(right - 1, left - 1, -1):\n            out.append(m[bot][j])\n    if left < right:\n        for i in range(bot - 1, top, -1):\n            out.append(m[i][left])\n    top, bot, left, right = top + 1, bot - 1, left + 1, right - 1\nprint(' '.join(out))",
  "count-islands": "import sys\nd = sys.stdin.read().split()\nr, c = int(d[0]), int(d[1])\ng = [list(row) for row in d[2:2 + r]]\ncount = 0\nfor i in range(r):\n    for j in range(c):\n        if g[i][j] == '1':\n            count += 1\n            st = [(i, j)]\n            g[i][j] = '0'\n            while st:\n                x, y = st.pop()\n                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):\n                    if 0 <= nx < r and 0 <= ny < c and g[nx][ny] == '1':\n                        g[nx][ny] = '0'\n                        st.append((nx, ny))\nprint(count)",
  "longest-increasing": "import sys, bisect\nd = list(map(int, sys.stdin.read().split()))\nn = d[0]\ntails = []\nfor x in d[1:1 + n]:\n    i = bisect.bisect_left(tails, x)\n    if i == len(tails):\n        tails.append(x)\n    else:\n        tails[i] = x\nprint(len(tails))",
  "coin-change": "import sys\nd = list(map(int, sys.stdin.read().split()))\namt, n = d[0], d[1]\ncoins = d[2:2 + n]\nINF = float('inf')\nbest = [0] + [INF] * amt\nfor a in range(1, amt + 1):\n    for c in coins:\n        if c <= a and best[a - c] + 1 < best[a]:\n            best[a] = best[a - c] + 1\nprint(best[amt] if best[amt] != INF else -1)",
  "edit-distance": "a = input().strip()\nb = input().strip()\nprev = list(range(len(b) + 1))\nfor i in range(1, len(a) + 1):\n    cur = [i] + [0] * len(b)\n    for j in range(1, len(b) + 1):\n        cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] != b[j - 1]))\n    prev = cur\nprint(prev[-1])",
  "int-to-roman": "n = int(input())\nvals = [(1000, 'M'), (900, 'CM'), (500, 'D'), (400, 'CD'), (100, 'C'), (90, 'XC'), (50, 'L'), (40, 'XL'), (10, 'X'), (9, 'IX'), (5, 'V'), (4, 'IV'), (1, 'I')]\nout = ''\nfor v, s in vals:\n    while n >= v:\n        out += s\n        n -= v\nprint(out)",
  "prime-factors": "n = int(input())\nout = []\np = 2\nwhile p * p <= n:\n    while n % p == 0:\n        out.append(p)\n        n //= p\n    p += 1\nif n > 1:\n    out.append(n)\nprint(' '.join(map(str, out)))",
  "next-permutation": "import sys\nd = list(map(int, sys.stdin.read().split()))\nn = d[0]\na = d[1:1 + n]\ni = n - 2\nwhile i >= 0 and a[i] >= a[i + 1]:\n    i -= 1\nif i >= 0:\n    j = n - 1\n    while a[j] <= a[i]:\n        j -= 1\n    a[i], a[j] = a[j], a[i]\na[i + 1:] = reversed(a[i + 1:])\nprint(' '.join(map(str, a)))",
  "top-words": "from collections import Counter\nc = Counter(input().split())\nfor w, k in sorted(c.items(), key=lambda x: (-x[1], x[0]))[:3]:\n    print(w, k)",
  "max-subarray": "import sys\nd = list(map(int, sys.stdin.read().split()))\nn = d[0]\nbest = cur = d[1]\nfor x in d[2:1 + n]:\n    cur = max(x, cur + x)\n    best = max(best, cur)\nprint(best)",
  "longest-palindrome": "s = input().strip()\nbest = 0\nfor c in range(len(s)):\n    for l, r in ((c, c), (c, c + 1)):\n        while l >= 0 and r < len(s) and s[l] == s[r]:\n            l -= 1\n            r += 1\n        best = max(best, r - l - 1)\nprint(best)",
});

// The generated coding problems in the question bank carry their own Python solution
const bank = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/questions/code.json"), "utf8")) as {
  id: string;
  content: { solution: string };
}[];
for (const p of bank) SOLUTIONS[p.id] = p.content.solution;
