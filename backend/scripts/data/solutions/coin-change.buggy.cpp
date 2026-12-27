#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // BUG: greedy, always takes the largest coin first
    int n, amt; cin >> n >> amt; vector<int> c(n);
    for (auto &x : c) cin >> x;
    sort(c.rbegin(), c.rend()); long long cnt = 0;
    for (int x : c) { cnt += amt / x; amt %= x; }
    cout << (amt == 0 ? cnt : -1) << "\n";
    return 0;
}
