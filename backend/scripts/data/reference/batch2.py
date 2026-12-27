#!/usr/bin/env python3
"""CodeRoad problem batch 2: generates problem JSON, verifies references against brute force,
and compiles/runs ok + buggy C++ solutions through every test.
Usage: python3 batch2.py <backend/scripts/data dir>"""
import json, os, random, subprocess, sys, tempfile, bisect
from collections import deque

random.seed(1337)
OUT = sys.argv[1]
for d in ("problems", "solutions", "reference"):
    os.makedirs(f"{OUT}/{d}", exist_ok=True)

# ---------------- references (fast) and brute forces (independent algorithms) ----------------
def vp_ref(i):
    st = []; m = {")": "(", "]": "[", "}": "{"}
    for c in i.strip():
        if c in "([{": st.append(c)
        else:
            if not st or st.pop() != m[c]: return "false"
    return "false" if st else "true"
def vp_brute(i):
    s = i.strip()
    while True:
        t = s.replace("()", "").replace("[]", "").replace("{}", "")
        if t == s: break
        s = t
    return "true" if s == "" else "false"

def _nums(i): return [list(map(int, l.split())) for l in i.strip().split("\n")]
def bs_ref(i):
    (n, t), a = _nums(i)
    k = bisect.bisect_left(a, t)
    return str(k if k < n and a[k] == t else -1)
def bs_brute(i):
    (n, t), a = _nums(i)
    for k, v in enumerate(a):
        if v == t: return str(k)
    return "-1"

def bt_ref(i):
    n, = _nums(i)[0]; a = _nums(i)[1]; lo = a[0]; best = 0
    for p in a: lo = min(lo, p); best = max(best, p - lo)
    return str(best)
def bt_brute(i):
    a = _nums(i)[1]; best = 0
    for x in range(len(a)):
        for y in range(x + 1, len(a)): best = max(best, a[y] - a[x])
    return str(best)

def cs_ref(i):
    n = int(i.strip()); a, b = 1, 2
    if n == 1: return "1"
    for _ in range(n - 2): a, b = b, a + b
    return str(b)
def cs_brute(i):
    def f(n): return 1 if n <= 1 else f(n - 1) + f(n - 2)
    return str(f(int(i.strip())))

def ls_ref(i):
    s = i.strip(); last = {}; l = 0; best = 0
    for r, c in enumerate(s):
        if c in last and last[c] >= l: l = last[c] + 1
        last[c] = r; best = max(best, r - l + 1)
    return str(best)
def ls_brute(i):
    s = i.strip(); best = 0
    for x in range(len(s)):
        for y in range(x + 1, len(s) + 1):
            if len(set(s[x:y])) == y - x: best = max(best, y - x)
    return str(best)

def _grid(i):
    L = i.strip().split("\n"); r, c = map(int, L[0].split()); return r, c, L[1:1 + r]
def ni_ref(i):
    r, c, g = _grid(i); seen = [[False] * c for _ in range(r)]; cnt = 0
    for x in range(r):
        for y in range(c):
            if g[x][y] == "1" and not seen[x][y]:
                cnt += 1; q = deque([(x, y)]); seen[x][y] = True
                while q:
                    a, b = q.popleft()
                    for da, db in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        u, v = a + da, b + db
                        if 0 <= u < r and 0 <= v < c and g[u][v] == "1" and not seen[u][v]:
                            seen[u][v] = True; q.append((u, v))
    return str(cnt)
def ni_brute(i):  # union-find
    r, c, g = _grid(i); p = list(range(r * c))
    def f(x):
        while p[x] != x: p[x] = p[p[x]]; x = p[x]
        return x
    for x in range(r):
        for y in range(c):
            if g[x][y] == "1":
                if x + 1 < r and g[x + 1][y] == "1": p[f(x * c + y)] = f((x + 1) * c + y)
                if y + 1 < c and g[x][y + 1] == "1": p[f(x * c + y)] = f(x * c + y + 1)
    return str(len({f(x * c + y) for x in range(r) for y in range(c) if g[x][y] == "1"}))

def cc_ref(i):
    (n, amt), coins = _nums(i); INF = 10**9; dp = [0] + [INF] * amt
    for a in range(1, amt + 1):
        for c in coins:
            if c <= a and dp[a - c] + 1 < dp[a]: dp[a] = dp[a - c] + 1
    return str(dp[amt] if dp[amt] < INF else -1)
def cc_brute(i):  # BFS over remaining amount
    (n, amt), coins = _nums(i); seen = {amt}; q = deque([(amt, 0)])
    while q:
        a, d = q.popleft()
        if a == 0: return str(d)
        for c in coins:
            if a - c >= 0 and a - c not in seen: seen.add(a - c); q.append((a - c, d + 1))
    return "-1"

# ---------------- random small input generators for the cross-check ----------------
def r_vp(): return "".join(random.choice("()[]{}") for _ in range(random.randint(1, 10)))
def r_bs():
    n = random.randint(1, 8); a = sorted(random.sample(range(-20, 21), n)); return f"{n} {random.randint(-22, 22)}\n{' '.join(map(str, a))}"
def r_bt():
    n = random.randint(1, 8); return f"{n}\n{' '.join(str(random.randint(0, 20)) for _ in range(n))}"
def r_cs(): return str(random.randint(1, 18))
def r_ls(): return "".join(random.choice("abc") for _ in range(random.randint(1, 10)))
def r_ni():
    r, c = random.randint(1, 5), random.randint(1, 5)
    return f"{r} {c}\n" + "\n".join("".join(random.choice("01") for _ in range(c)) for _ in range(r))
def r_cc():
    n = random.randint(1, 4); coins = random.sample(range(1, 12), n); return f"{n} {random.randint(0, 40)}\n{' '.join(map(str, coins))}"

# ---------------- test builders ----------------
def snake(rows, cols):
    g = []
    for r in range(rows):
        if r % 2 == 0: g.append("1" * cols)
        else:
            k = ["0"] * cols; k[cols - 1 if (r // 2) % 2 == 0 else 0] = "1"; g.append("".join(k))
    return f"{rows} {cols}\n" + "\n".join(g)
def rand_grid(r, c, p=0.5):
    return f"{r} {c}\n" + "\n".join("".join("1" if random.random() < p else "0" for _ in range(c)) for _ in range(r))
big_a = sorted(random.sample(range(-10**9, 10**9), 20000)); big_t = big_a[random.randint(0, 19999)]
walk = [5000]
for _ in range(19999): walk.append(max(0, min(10**9, walk[-1] + random.randint(-300, 320))))

# ---------------- C++ helpers ----------------
HDR = "#include <bits/stdc++.h>\nusing namespace std;\n\n"
def prog(body): return HDR + "int main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n" + body + "\n    return 0;\n}\n"

P = []  # problem definitions

P.append(dict(
 slug="valid-parentheses", title="Valid Parentheses", difficulty="Easy", topics=["Stack", "Strings"],
 companies=["Amazon", "Microsoft", "Google"], ref=vp_ref, brute=vp_brute, rnd=r_vp,
 description="You are given a string made only of the characters ( ) [ ] { }. Decide whether the brackets are valid: every opening bracket must be closed by the same type of bracket, and brackets must be closed in the correct order.\n\nInput: one line containing the string s.\nOutput: print true if s is valid, otherwise print false.",
 constraints="1 <= |s| <= 10^4. s contains only ( ) [ ] { }.",
 examples=[("()[]{}", "true", "Each opening bracket is closed right away."), ("(]", "false", "A ( cannot be closed by a ]."), ("([)]", "false", "The brackets close in the wrong order.")],
 visible=["()[]{}", "(]"],
 hidden=[(")", "closing-first"), ("((", "unclosed"), ("(()))", "extra-closing"), ("{[()]}", "nested"), ("([)]", "interleaved"), ("{[(])}", "interleaved"), ("(" * 5000 + ")" * 5000, "max-size"), ("()" * 4999 + "(", "max-size")],
 starter=prog('    string s;\n    cin >> s;\n\n    // Write your solution here and print "true" or "false"\n    bool valid = false;\n\n    cout << (valid ? "true" : "false") << "\\n";'),
 ok=prog('''    string s; cin >> s;
    vector<char> st; bool ok = true;
    for (char c : s) {
        if (c == '(' || c == '[' || c == '{') st.push_back(c);
        else {
            if (st.empty()) { ok = false; break; }
            char o = st.back(); st.pop_back();
            if ((c == ')' && o != '(') || (c == ']' && o != '[') || (c == '}' && o != '{')) { ok = false; break; }
        }
    }
    if (!st.empty()) ok = false;
    cout << (ok ? "true" : "false") << "\\n";'''),
 buggy=prog('''    // BUG: only counts each bracket type, ignores order
    string s; cin >> s; int a = 0, b = 0, c = 0;
    for (char ch : s) { if (ch=='(') a++; if (ch==')') a--; if (ch=='[') b++; if (ch==']') b--; if (ch=='{') c++; if (ch=='}') c--; }
    cout << ((a == 0 && b == 0 && c == 0) ? "true" : "false") << "\\n";'''),
 hints=["Look at the order of the brackets, not only how many there are. What does ([)] tell you?",
        "When you meet a closing bracket, which earlier opening bracket must it pair with?",
        "You need a collection where the most recently added item is the first one you get back.",
        "A stack fits: push each opening bracket, and on a closing bracket pop and compare. Handle an empty stack, and a non-empty stack at the end."],
 fh=[("closing-first", "Closing bracket with nothing open", "What should your code do when a closing bracket appears and no bracket is currently open?"),
     ("unclosed", "Brackets left open", "After reading the whole string, how can you tell whether any opening bracket was never closed?"),
     ("extra-closing", "More closers than openers", "What happens in your code when there are more closing brackets than opening ones?"),
     ("nested", "Deep nesting", "Does your logic still work when brackets are nested several levels deep?"),
     ("interleaved", "Wrong closing order", "Is checking that each bracket type appears equally often enough? Try ([)] by hand."),
     ("max-size", "Large input", "Does your solution still behave correctly and quickly with 10,000 characters?")],
 cx="O(n) time, O(n) space"))

P.append(dict(
 slug="binary-search", title="Binary Search", difficulty="Easy", topics=["Binary Search", "Arrays"],
 companies=["Microsoft", "Adobe", "Flipkart"], ref=bs_ref, brute=bs_brute, rnd=r_bs,
 description="You are given an array of distinct integers sorted in ascending order and a target value. Find the 0-based index of the target, or report that it is not present.\n\nInput: line 1 has n and target. Line 2 has the n integers.\nOutput: print the index of the target, or -1 if it does not exist.",
 constraints="1 <= n <= 20000. All values are distinct and sorted ascending. -10^9 <= values, target <= 10^9.",
 examples=[("5 3\n-1 0 3 5 9", "2", "3 is at index 2."), ("5 2\n-1 0 3 5 9", "-1", "2 is not in the array.")],
 visible=["5 3\n-1 0 3 5 9", "5 2\n-1 0 3 5 9"],
 hidden=[("1 7\n7", "single-element"), ("1 4\n7", "single-element"), ("5 9\n-1 0 3 5 9", "last-element"), ("5 -1\n-1 0 3 5 9", "first-element"),
         ("6 0\n-5 -3 -1 2 4 8", "not-found-between"), ("4 -100\n-50 -20 3 10", "not-found-below"), ("4 100\n-50 -20 3 10", "not-found-above"),
         ("4 3\n-7 -5 3 9", "negatives"), ("2 -1000000000\n-1000000000 1000000000", "large-values"), (f"20000 {big_t}\n{' '.join(map(str, big_a))}", "max-size")],
 starter=prog('    int n;\n    long long target;\n    cin >> n >> target;\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    // Write your solution here and print the index, or -1\n    int answer = -1;\n\n    cout << answer << "\\n";'),
 ok=prog('''    int n; long long t; cin >> n >> t; vector<long long> a(n);
    for (auto &x : a) cin >> x;
    int lo = 0, hi = n - 1, ans = -1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;
        if (a[mid] == t) { ans = mid; break; }
        if (a[mid] < t) lo = mid + 1; else hi = mid - 1;
    }
    cout << ans << "\\n";'''),
 buggy=prog('''    // BUG: loop condition lo < hi skips the last remaining candidate
    int n; long long t; cin >> n >> t; vector<long long> a(n);
    for (auto &x : a) cin >> x;
    int lo = 0, hi = n - 1;
    while (lo < hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] == t) { cout << mid << "\\n"; return 0; }
        if (a[mid] < t) lo = mid + 1; else hi = mid - 1;
    }
    cout << -1 << "\\n";'''),
 hints=["The array is sorted. What can you learn about the target by comparing it with the middle element?",
        "After one comparison, how much of the array can you stop looking at?",
        "Keep a window of positions that could still hold the target, and shrink it every step.",
        "Binary search: compare with the middle, move the left or right end past it, and stop when the window is empty. Check the window bounds carefully."],
 fh=[("single-element", "Window of one element", "What does your loop do when only one position is left to check?"),
     ("last-element", "Target at the right end", "Can your search ever reach the last index of the array?"),
     ("first-element", "Target at the left end", "Can your search ever reach index 0?"),
     ("not-found-between", "Missing value inside the range", "How does your loop know it should stop when the target is simply not there?"),
     ("not-found-below", "Target smaller than everything", "What happens when the target is smaller than every element?"),
     ("not-found-above", "Target larger than everything", "What happens when the target is larger than every element?"),
     ("negatives", "Negative values", "Does your comparison logic depend on values being positive?"),
     ("large-values", "Extreme values", "Are your variables large enough for values up to 10^9 in magnitude?"),
     ("max-size", "Large input", "Does your approach still finish quickly with 20,000 elements?")],
 cx="O(log n) time, O(1) extra space"))

P.append(dict(
 slug="best-time-to-buy-and-sell-stock", title="Best Time to Buy and Sell Stock", difficulty="Easy", topics=["Arrays", "Greedy"],
 companies=["Amazon", "Meta", "Flipkart"], ref=bt_ref, brute=bt_brute, rnd=r_bt,
 description="You are given the price of a stock on each day. You may buy once and sell once, and the sale must happen on a later day than the purchase. Find the maximum profit you can make. If no profit is possible, the answer is 0.\n\nInput: line 1 has n. Line 2 has the n prices in day order.\nOutput: print the maximum profit.",
 constraints="1 <= n <= 20000. 0 <= price <= 10^9.",
 examples=[("6\n7 1 5 3 6 4", "5", "Buy at 1 on day 2, sell at 6 on day 5."), ("5\n7 6 4 3 1", "0", "Prices only fall, so do not trade.")],
 visible=["6\n7 1 5 3 6 4", "5\n7 6 4 3 1"],
 hidden=[("1\n5", "single-day"), ("4\n3 3 3 3", "flat"), ("5\n10 2 8 1 3", "min-late"), ("5\n1 2 3 4 5", "increasing"), ("3\n2 4 1", "late-dip"),
         ("2\n0 1000000000", "large-values"), ("2\n1000000000 0", "decreasing"), (f"20000\n{' '.join(map(str, walk))}", "max-size")],
 starter=prog('    int n;\n    cin >> n;\n    vector<long long> p(n);\n    for (int i = 0; i < n; i++) cin >> p[i];\n\n    // Write your solution here and print the maximum profit\n    long long best = 0;\n\n    cout << best << "\\n";'),
 ok=prog('''    int n; cin >> n; vector<long long> p(n);
    for (auto &x : p) cin >> x;
    long long lo = p[0], best = 0;
    for (long long x : p) { lo = min(lo, x); best = max(best, x - lo); }
    cout << best << "\\n";'''),
 buggy=prog('''    // BUG: buys at the single cheapest day overall, even if cheaper-then-better trades exist earlier
    int n; cin >> n; vector<long long> p(n);
    for (auto &x : p) cin >> x;
    int mi = min_element(p.begin(), p.end()) - p.begin();
    long long best = 0;
    for (int j = mi + 1; j < n; j++) best = max(best, p[j] - p[mi]);
    cout << best << "\\n";'''),
 hints=["Imagine you are standing on day i and want to sell today. What is the best day you could have bought on?",
        "You do not need to try every pair of days. What single value about the past is worth remembering?",
        "As you walk through the days, keep the cheapest price seen so far.",
        "At each day, profit if you sell today is price minus the cheapest earlier price. Keep the best of these, and never go below 0."],
 fh=[("single-day", "Only one day", "If there is a single day, can any trade happen?"),
     ("flat", "No price change", "What should the answer be when every price is the same?"),
     ("min-late", "Cheapest day is not the best buying day", "Is the lowest price in the whole list always the day you should buy on?"),
     ("increasing", "Always rising prices", "In a rising list, which day gives the biggest profit?"),
     ("late-dip", "Price drops after a good trade", "Does a low price near the end of the list change an earlier good trade?"),
     ("large-values", "Extreme prices", "Are your variables large enough for prices up to 10^9 and their differences?"),
     ("decreasing", "Falling prices", "What do you print when no profitable trade exists?"),
     ("max-size", "Large input", "Does your approach stay fast with 20,000 prices?")],
 cx="O(n) time, O(1) extra space"))

P.append(dict(
 slug="climbing-stairs", title="Climbing Stairs", difficulty="Easy", topics=["Dynamic Programming"],
 companies=["Amazon", "Adobe", "Microsoft"], ref=cs_ref, brute=cs_brute, rnd=r_cs,
 description="You are climbing a staircase with n steps. Each move you can climb either 1 step or 2 steps. Count the number of distinct sequences of moves that take you exactly to the top.\n\nInput: one integer n.\nOutput: print the number of distinct ways.",
 constraints="1 <= n <= 80. The answer fits in a signed 64-bit integer.",
 examples=[("2", "2", "1+1 or 2."), ("3", "3", "1+1+1, 1+2 or 2+1.")],
 visible=["2", "3"],
 hidden=[("1", "minimum"), ("4", "basic"), ("10", "basic"), ("45", "exponential"), ("46", "overflow"), ("80", "max-size")],
 starter=prog('    int n;\n    cin >> n;\n\n    // Write your solution here and print the number of ways\n    long long ways = 0;\n\n    cout << ways << "\\n";'),
 ok=prog('''    int n; cin >> n; long long a = 1, b = 2;
    if (n == 1) { cout << 1 << "\\n"; return 0; }
    for (int i = 3; i <= n; i++) { long long c = a + b; a = b; b = c; }
    cout << b << "\\n";'''),
 buggy=prog('''    // BUG: 32-bit int overflows for larger n
    int n; cin >> n; int a = 1, b = 2;
    if (n == 1) { cout << 1 << "\\n"; return 0; }
    for (int i = 3; i <= n; i++) { int c = a + b; a = b; b = c; }
    cout << b << "\\n";'''),
 hints=["Think about the very last move. From which steps could you have made it?",
        "If you know the number of ways to reach the two steps just below the top, can you get the number of ways to reach the top?",
        "The same smaller questions get asked again and again. How can you avoid answering them twice?",
        "Each count is built from the two counts just below it. Work upward from the smallest staircases, and use a type that can hold large answers."],
 fh=[("minimum", "Smallest staircase", "How many ways are there when there is only one step?"),
     ("exponential", "Repeated work", "If you ask the same smaller question twice, does your code redo all of its work?"),
     ("overflow", "Answer too large for the type", "How big does the answer get for n = 80, and can your variable type hold that?"),
     ("max-size", "Largest input", "Does your solution stay correct and fast at n = 80?")],
 cx="O(n) time, O(1) extra space"))

P.append(dict(
 slug="longest-substring-without-repeating-characters", title="Longest Substring Without Repeating Characters", difficulty="Medium", topics=["Strings", "Sliding Window", "Hash Map"],
 companies=["Amazon", "Google", "Microsoft"], ref=ls_ref, brute=ls_brute, rnd=r_ls,
 description="Given a string, find the length of the longest substring that contains no repeated character. A substring is a contiguous part of the string.\n\nInput: one line containing the string s (lowercase letters only).\nOutput: print the length of the longest such substring.",
 constraints="1 <= |s| <= 10^5. s contains only lowercase English letters.",
 examples=[("abcabcbb", "3", "The longest is abc."), ("bbbbb", "1", "The longest is b."), ("pwwkew", "3", "The longest is wke. pwke is a subsequence, not a substring.")],
 visible=["abcabcbb", "bbbbb"],
 hidden=[("a", "single-char"), ("abcdefg", "all-unique"), ("pwwkew", "contiguous"), ("abba", "stale-index"), ("tmmzuxt", "stale-index"),
         ("ab" * 50000, "max-size"), ("".join(random.choice("abcdefghijklmnopqrstuvwxyz") for _ in range(100000)), "max-size")],
 starter=prog('    string s;\n    cin >> s;\n\n    // Write your solution here and print the length\n    int best = 0;\n\n    cout << best << "\\n";'),
 ok=prog('''    string s; cin >> s; vector<int> last(26, -1); int l = 0, best = 0;
    for (int r = 0; r < (int)s.size(); r++) {
        int c = s[r] - 'a';
        if (last[c] >= l) l = last[c] + 1;
        last[c] = r; best = max(best, r - l + 1);
    }
    cout << best << "\\n";'''),
 buggy=prog('''    // BUG: counts distinct letters in the whole string (a subsequence idea, not a substring)
    string s; cin >> s; set<char> d(s.begin(), s.end());
    cout << d.size() << "\\n";'''),
 hints=["Which part of the string are you currently looking at, and what must be true about it?",
        "When a character repeats, which characters can no longer be part of the current window?",
        "Keep a window with a left end and a right end. Move the right end forward one step at a time.",
        "Remember the last position of each character. When the new character was seen inside the window, move the left end just past that position, and never move the left end backwards."],
 fh=[("single-char", "One character", "What is the answer for a string with just one character?"),
     ("all-unique", "No repeats at all", "What should happen when no character repeats?"),
     ("contiguous", "Substring vs subsequence", "Must the characters you count be next to each other in the string?"),
     ("stale-index", "Old repeats outside the window", "If a character repeated earlier but is no longer inside your window, should it still force the window to shrink?"),
     ("max-size", "Large input", "Does your approach stay fast with 100,000 characters?")],
 cx="O(n) time, O(1) extra space (26 letters)"))

P.append(dict(
 slug="number-of-islands", title="Number of Islands", difficulty="Medium", topics=["Graphs", "Matrix"],
 companies=["Amazon", "Meta", "Google"], ref=ni_ref, brute=ni_brute, rnd=r_ni,
 description="You are given a grid of 0s (water) and 1s (land). An island is a group of land cells connected horizontally or vertically (not diagonally). Count the islands.\n\nInput: line 1 has r and c. Then r lines follow, each a string of c characters, 0 or 1.\nOutput: print the number of islands.",
 constraints="1 <= r, c <= 300. Each cell is 0 or 1.",
 examples=[("4 5\n11000\n11000\n00100\n00011", "3", "Three separate groups of land."), ("3 3\n111\n010\n111", "1", "All land cells are connected.")],
 visible=["4 5\n11000\n11000\n00100\n00011", "3 3\n111\n010\n111"],
 hidden=[("2 2\n00\n00", "all-water"), ("3 3\n111\n111\n111", "all-land"), ("1 1\n1", "single-cell"), ("3 3\n101\n010\n101", "diagonal"), ("2 3\n001\n100", "edge-wrap"),
         ("1 5\n10101", "single-row"), ("5 1\n1\n0\n1\n1\n0", "single-column"), (snake(101, 101), "winding"), (rand_grid(300, 300, 0.5), "max-size")],
 starter=prog('    int r, c;\n    cin >> r >> c;\n    vector<string> grid(r);\n    for (int i = 0; i < r; i++) cin >> grid[i];\n\n    // Write your solution here and print the number of islands\n    int islands = 0;\n\n    cout << islands << "\\n";'),
 ok=prog('''    int r, c; cin >> r >> c; vector<string> g(r);
    for (auto &row : g) cin >> row;
    int cnt = 0; int dx[4] = {1, -1, 0, 0}, dy[4] = {0, 0, 1, -1};
    for (int i = 0; i < r; i++) for (int j = 0; j < c; j++) {
        if (g[i][j] != '1') continue;
        cnt++; queue<pair<int,int>> q; q.push({i, j}); g[i][j] = '0';
        while (!q.empty()) {
            auto [x, y] = q.front(); q.pop();
            for (int d = 0; d < 4; d++) {
                int u = x + dx[d], v = y + dy[d];
                if (u >= 0 && u < r && v >= 0 && v < c && g[u][v] == '1') { g[u][v] = '0'; q.push({u, v}); }
            }
        }
    }
    cout << cnt << "\\n";'''),
 buggy=prog('''    // BUG: flattens the grid and treats index +-1 as neighbours, so rows wrap into each other
    int r, c; cin >> r >> c; string f, row;
    for (int i = 0; i < r; i++) { cin >> row; f += row; }
    int n = f.size(), cnt = 0; vector<bool> vis(n, false);
    for (int i = 0; i < n; i++) {
        if (f[i] != '1' || vis[i]) continue;
        cnt++; queue<int> q; q.push(i); vis[i] = true;
        while (!q.empty()) {
            int u = q.front(); q.pop(); int ds[4] = {-1, 1, -c, c};
            for (int d : ds) { int v = u + d; if (v >= 0 && v < n && f[v] == '1' && !vis[v]) { vis[v] = true; q.push(v); } }
        }
    }
    cout << cnt << "\\n";'''),
 hints=["When you find a land cell, what else belongs to the same island?",
        "How can you visit every land cell connected to a starting cell without visiting any twice?",
        "After exploring an island, make sure its cells are never counted again. Count one island per new exploration.",
        "Use BFS or DFS from each unvisited land cell, moving only up, down, left and right, and checking the grid edges on every move."],
 fh=[("all-water", "No land at all", "What should be printed when the grid contains no land?"),
     ("all-land", "One big island", "Does your code count a fully filled grid as exactly one island?"),
     ("single-cell", "Tiny grid", "Does your code work for a 1 x 1 grid?"),
     ("diagonal", "Diagonal neighbours", "Are two land cells that only touch at a corner part of the same island?"),
     ("edge-wrap", "Edges of rows", "Can the last cell of one row ever count as a neighbour of the first cell of the next row?"),
     ("single-row", "One row only", "Does your neighbour check stay inside the grid when there is just one row?"),
     ("single-column", "One column only", "Does your neighbour check stay inside the grid when there is just one column?"),
     ("winding", "Long winding island", "Can your exploration handle one island that snakes through thousands of cells?"),
     ("max-size", "Largest grid", "Does your solution stay fast on a 300 x 300 grid?")],
 cx="O(r * c) time, O(r * c) space"))

P.append(dict(
 slug="coin-change", title="Coin Change", difficulty="Medium", topics=["Dynamic Programming"],
 companies=["Amazon", "Google", "Flipkart"], ref=cc_ref, brute=cc_brute, rnd=r_cc,
 description="You are given coin values (each coin can be used any number of times) and a target amount. Find the fewest coins needed to make exactly that amount. If it cannot be made, the answer is -1.\n\nInput: line 1 has n (number of coin types) and amount. Line 2 has the n distinct coin values.\nOutput: print the fewest number of coins, or -1.",
 constraints="1 <= n <= 12. 1 <= coin <= 10^4. 0 <= amount <= 10^4. Coin values are distinct.",
 examples=[("3 11\n1 2 5", "3", "11 = 5 + 5 + 1."), ("1 3\n2", "-1", "3 cannot be made from 2s.")],
 visible=["3 11\n1 2 5", "1 3\n2"],
 hidden=[("2 0\n1 5", "zero-amount"), ("3 6\n1 3 4", "greedy-fails"), ("3 12\n1 5 6", "greedy-fails"), ("2 7\n2 4", "impossible"), ("1 10\n10", "single-coin"),
         ("3 9999\n1 2 5", "exponential"), ("4 6249\n186 419 83 408", "max-size"), ("4 10000\n7 13 29 31", "max-size")],
 starter=prog('    int n, amount;\n    cin >> n >> amount;\n    vector<int> coins(n);\n    for (int i = 0; i < n; i++) cin >> coins[i];\n\n    // Write your solution here and print the fewest coins, or -1\n    int answer = -1;\n\n    cout << answer << "\\n";'),
 ok=prog('''    int n, amt; cin >> n >> amt; vector<int> c(n);
    for (auto &x : c) cin >> x;
    const int INF = 1e9; vector<int> dp(amt + 1, INF); dp[0] = 0;
    for (int a = 1; a <= amt; a++) for (int x : c) if (x <= a && dp[a - x] + 1 < dp[a]) dp[a] = dp[a - x] + 1;
    cout << (dp[amt] >= INF ? -1 : dp[amt]) << "\\n";'''),
 buggy=prog('''    // BUG: greedy, always takes the largest coin first
    int n, amt; cin >> n >> amt; vector<int> c(n);
    for (auto &x : c) cin >> x;
    sort(c.rbegin(), c.rend()); long long cnt = 0;
    for (int x : c) { cnt += amt / x; amt %= x; }
    cout << (amt == 0 ? cnt : -1) << "\\n";'''),
 hints=["Suppose you already knew the best answer for every smaller amount. How could that help with this amount?",
        "Think about the last coin you use. What amount was left before using it?",
        "Is always taking the biggest coin first guaranteed to be best? Try coins 1, 3, 4 and amount 6.",
        "Work upward from amount 0. For each amount, try every coin that fits and build on the best answer for the smaller remaining amount. Mark unreachable amounts clearly."],
 fh=[("zero-amount", "Amount zero", "How many coins do you need to make an amount of zero?"),
     ("greedy-fails", "Largest coin first is not always best", "Is taking the largest coin that fits always the best choice? Try coins 1, 3, 4 and amount 6."),
     ("impossible", "Amount that cannot be made", "How does your code recognise that an amount cannot be formed?"),
     ("single-coin", "Only one coin type", "Does your code work when there is exactly one coin type?"),
     ("exponential", "Repeated work", "If you ask for the answer to the same amount twice, does your code redo all of the work?"),
     ("max-size", "Large amount", "Does your approach finish quickly with an amount of 10,000?")],
 cx="O(n * amount) time, O(amount) space"))

# ---------------- build, cross-check, write ----------------
def norm(s): return "\n".join(l.rstrip() for l in s.replace("\r\n", "\n").strip().split("\n"))
def run(binp, inp, to=4):
    try:
        p = subprocess.run([binp], input=inp, capture_output=True, text=True, timeout=to)
        return p.returncode, p.stdout
    except subprocess.TimeoutExpired:
        return "TLE", ""

def tidy(code):
    head, _, rest = code.partition("    // Write your solution here")
    first_line = rest.partition("\n")[0]
    return head + "    // Write your solution here" + first_line + "\n\n    return 0;\n}\n"

summary = []
work = tempfile.mkdtemp()
fail = False
for p in P:
    slug = p["slug"]
    p["starter"] = tidy(p["starter"])
    # cross-check reference vs brute
    for _ in range(400):
        x = p["rnd"]()
        assert p["ref"](x) == p["brute"](x), (slug, x, p["ref"](x), p["brute"](x))
    # large tests: brute only where cheap, else ref (reference itself was cross-checked on 400 randoms)
    def exp(x):
        r = p["ref"](x)
        if len(x) < 60 and slug != "climbing-stairs":
            assert r == p["brute"](x), (slug, x)
        if slug == "climbing-stairs" and int(x) <= 20: assert r == p["brute"](x)
        return r
    visible = [{"input": x, "expectedOutput": exp(x), "tag": "basic"} for x in p["visible"]]
    hidden = [{"input": x, "expectedOutput": exp(x), "tag": t} for x, t in p["hidden"]]
    assert len(visible) >= 2 and len(hidden) >= 6
    doc = {
        "title": p["title"], "slug": slug, "description": p["description"], "difficulty": p["difficulty"],
        "topics": p["topics"], "companies": p["companies"], "constraints": p["constraints"],
        "examples": [{"input": a, "output": b, "explanation": c} for a, b, c in p["examples"]],
        "starterCode": p["starter"], "supportedLanguages": ["cpp"], "timeLimit": 1000, "memoryLimit": 256,
        "visibleTestCases": visible, "hiddenTestCases": hidden,
        "hintLadder": [{"level": i + 1, "content": h} for i, h in enumerate(p["hints"])],
        "failureHints": [{"tag": t, "concept": c, "question": q} for t, c, q in p["fh"]],
        "expectedComplexity": p["cx"],
    }
    # every failure-hint tag must exist in hidden tests, and every non-basic hidden tag must have a hint
    ht = {t for _, t in p["hidden"]}; ft = {t for t, _, _ in p["fh"]}
    assert ht - {"basic"} <= ft | {"basic"}, (slug, ht - ft)
    assert ft <= ht, (slug, ft - ht)
    # example outputs agree with the reference
    for a, b, _ in p["examples"]: assert p["ref"](a) == b, (slug, a)
    with open(f"{OUT}/problems/{slug}.json", "w", newline="\n") as f: json.dump(doc, f, indent=2, ensure_ascii=False); f.write("\n")
    open(f"{OUT}/solutions/{slug}.ok.cpp", "w", newline="\n").write(p["ok"])
    open(f"{OUT}/solutions/{slug}.buggy.cpp", "w", newline="\n").write(p["buggy"])

    # compile starter / ok / buggy
    bins = {}
    for kind, code in (("starter", p["starter"]), ("ok", p["ok"]), ("buggy", p["buggy"])):
        sp = f"{work}/{slug}.{kind}.cpp"; open(sp, "w").write(code); bp = f"{work}/{slug}.{kind}"
        c = subprocess.run(["g++", "-O2", "-std=c++17", "-o", bp, sp], capture_output=True, text=True)
        if c.returncode != 0: print("COMPILE FAIL", slug, kind, c.stderr[:400]); fail = True
        bins[kind] = bp
    tests = [("visible", t) for t in visible] + [("hidden", t) for t in hidden]
    # ok must pass everything
    okfail = [(k, t["tag"]) for k, t in tests if (lambda r: r[0] != 0 or norm(r[1]) != t["expectedOutput"])(run(bins["ok"], t["input"]))]
    # buggy must pass all visible and fail >=1 hidden
    res = [(k, t["tag"], run(bins["buggy"], t["input"])) for k, t in tests]
    vis_bad = [1 for (k, t), (_, _, r) in zip(tests, res) if k == "visible" and (r[0] != 0 or norm(r[1]) != t["expectedOutput"])]
    hid_bad = [tg for (k, t), (_, tg, r) in zip(tests, res) if k == "hidden" and (r[0] != 0 or norm(r[1]) != t["expectedOutput"])]
    starter_visible_pass = sum(1 for k, t in tests if k == "visible" and norm(run(bins["starter"], t["input"])[1]) == t["expectedOutput"])
    status = "OK" if (not okfail and not vis_bad and hid_bad and starter_visible_pass == 0) else "PROBLEM"
    if status != "OK": fail = True
    summary.append((slug, len(visible), len(hidden), status, f"ok-fails={okfail}", f"buggy-visible-fails={len(vis_bad)}", f"buggy first hidden fail={hid_bad[:1]}", f"starter passes visible={starter_visible_pass}"))

for s in summary: print(*s, sep=" | ")

# informational: naive recursion on climbing-stairs n=45 should exceed the 1s limit
naive = HDR + "long long f(int n){ return n<=1?1:f(n-1)+f(n-2);} int main(){int n;cin>>n;cout<<f(n)<<endl;}\n"
open(f"{work}/naive.cpp", "w").write(naive)
subprocess.run(["g++", "-O2", "-std=c++17", "-o", f"{work}/naive", f"{work}/naive.cpp"], check=True)
import time; t0 = time.time(); r = run(f"{work}/naive", "45", to=30); dt = time.time() - t0
print(f"naive recursion n=45: {dt:.2f}s (limit 1.0s) -> {'TLE as intended' if dt > 1.0 else 'NOT slow enough'}")
sys.exit(1 if fail else 0)
