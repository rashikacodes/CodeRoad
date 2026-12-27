#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int r, c; cin >> r >> c; vector<string> g(r);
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
    cout << cnt << "\n";
    return 0;
}
