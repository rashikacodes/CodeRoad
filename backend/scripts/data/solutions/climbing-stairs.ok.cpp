#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n; cin >> n; long long a = 1, b = 2;
    if (n == 1) { cout << 1 << "\n"; return 0; }
    for (int i = 3; i <= n; i++) { long long c = a + b; a = b; b = c; }
    cout << b << "\n";
    return 0;
}
