#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // BUG: flattens the grid and treats index +-1 as neighbours, so rows wrap into each other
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
    cout << cnt << "\n";
    return 0;
}
