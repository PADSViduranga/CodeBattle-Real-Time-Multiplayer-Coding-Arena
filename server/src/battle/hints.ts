// Two hints for each of the original (easy) problems
export const EASY_HINTS: Record<string, string[]> = {
  "sum-two": [
    "Read both numbers from the same line and convert them to integers.",
    "Split the line on the space, convert each part with int(), and print their sum.",
  ],
  "reverse-string": [
    "Strings can be read from the end to the start.",
    "In Python s[::-1] reverses a string; in other languages loop from the last index down to 0.",
  ],
  "count-vowels": [
    "Check each character to see if it's one of a, e, i, o, u.",
    "Lowercase the text first so 'A' and 'a' both count, then add 1 for every vowel.",
  ],
  "fizzbuzz": [
    "Check the 'divisible by both 3 and 5' case first.",
    "Use i % 15 == 0 for FizzBuzz, then i % 3 for Fizz, then i % 5 for Buzz, otherwise print i.",
  ],
  "is-palindrome": [
    "A palindrome reads the same forwards and backwards.",
    "Compare the string with its reversed copy and print YES or NO.",
  ],
  "max-number": [
    "The first line is just how many numbers there are.",
    "Read the second line, convert every number, and keep the largest one you see.",
  ],
  "even-or-odd": [
    "A number is even when dividing it by 2 leaves no remainder.",
    "Check n % 2 == 0 (this works for negative numbers too).",
  ],
  "factorial": [
    "n! = 1 x 2 x 3 x ... x n, and 0! = 1.",
    "Start with result = 1 and multiply it by every number from 2 to n. Use big numbers if your language needs them.",
  ],
  "sum-of-digits": [
    "Treat the number as text so you can look at one digit at a time.",
    "Convert each character to a number and add them all up.",
  ],
  "count-words": [
    "Words are separated by spaces.",
    "Split the line on whitespace and count the pieces (ignore empty pieces).",
  ],
  "biggest-gap": [
    "The biggest gap is between the smallest and the largest number.",
    "Find the max and the min of the list and print max - min.",
  ],
  "sum-of-list": [
    "The first number tells you how many numbers follow.",
    "Read the n numbers and keep a running total.",
  ],
  "title-case": [
    "Each word's first letter becomes uppercase; the rest stays as it is.",
    "Split on spaces, change the first character of each word to uppercase, and join them back with spaces.",
  ],
  "times-table": [
    "You need 10 lines, from 1 to 10.",
    "Loop i from 1 to 10 and print the line in exactly the format 'n x i = result'.",
  ],
  "is-prime": [
    "Numbers below 2 are not prime.",
    "Try dividing by every number from 2 up to the square root of n; if none divides it evenly, it's prime.",
  ],
  "count-letter": [
    "The word is on the first line and the letter on the second.",
    "Go through the word and add 1 every time a character equals the letter.",
  ],
  "fibonacci": [
    "Start from F(0) = 0 and F(1) = 1.",
    "Keep two variables and move them forward n times: (a, b) becomes (b, a + b).",
  ],
};
