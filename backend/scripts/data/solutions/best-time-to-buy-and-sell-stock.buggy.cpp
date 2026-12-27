#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // BUG: buys at the single cheapest day overall, even if cheaper-then-better trades exist earlier
    int n; cin >> n; vector<long long> p(n);
    for (auto &x : p) cin >> x;
    int mi = min_element(p.begin(), p.end()) - p.begin();
    long long best = 0;
    for (int j = mi + 1; j < n; j++) best = max(best, p[j] - p[mi]);
    cout << best << "\n";
    return 0;
}
