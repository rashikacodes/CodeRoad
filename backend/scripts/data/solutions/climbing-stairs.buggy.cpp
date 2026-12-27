#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // BUG: 32-bit int overflows for larger n
    int n; cin >> n; int a = 1, b = 2;
    if (n == 1) { cout << 1 << "\n"; return 0; }
    for (int i = 3; i <= n; i++) { int c = a + b; a = b; b = c; }
    cout << b << "\n";
    return 0;
}
