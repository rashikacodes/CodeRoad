#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // BUG: loop condition lo < hi skips the last remaining candidate
    int n; long long t; cin >> n >> t; vector<long long> a(n);
    for (auto &x : a) cin >> x;
    int lo = 0, hi = n - 1;
    while (lo < hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] == t) { cout << mid << "\n"; return 0; }
        if (a[mid] < t) lo = mid + 1; else hi = mid - 1;
    }
    cout << -1 << "\n";
    return 0;
}
