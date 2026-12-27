#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n; cin >> n; vector<long long> p(n);
    for (auto &x : p) cin >> x;
    long long lo = p[0], best = 0;
    for (long long x : p) { lo = min(lo, x); best = max(best, x - lo); }
    cout << best << "\n";
    return 0;
}
