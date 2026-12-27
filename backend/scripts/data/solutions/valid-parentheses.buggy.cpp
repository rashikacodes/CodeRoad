#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // BUG: only counts each bracket type, ignores order
    string s; cin >> s; int a = 0, b = 0, c = 0;
    for (char ch : s) { if (ch=='(') a++; if (ch==')') a--; if (ch=='[') b++; if (ch==']') b--; if (ch=='{') c++; if (ch=='}') c--; }
    cout << ((a == 0 && b == 0 && c == 0) ? "true" : "false") << "\n";
    return 0;
}
