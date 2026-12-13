// God tier: shell, regex and dense operator soup. Backslashes are doubled and
// backticks escaped because this whole block is a template literal.
export default `
grep -rn "TODO" src/ | awk '{print $1}' | sort -u > todo.txt
if [[ -f "$HOME/.bashrc" ]]; then source "$HOME/.bashrc"; fi
const re = /^[a-z0-9_-]{3,16}$/i; if (!re.test(name)) throw Error();
find . -name '*.log' -mtime +7 -exec rm -f {} \\;
cat access.log | grep -E '5[0-9]{2}' | wc -l
export PATH="/usr/local/bin:\${PATH}"; echo "\${PATH%%:*}"
const mask = (flags & 0xFF) | (mode << 8); state |= mask;
ps aux | grep -v grep | grep node | awk '{print $2}' | xargs kill -9
docker run --rm -it -v "$PWD":/app -w /app node:20 sh -c 'npm ci'
value = obj?.data?.items?.[0]?.name ?? "<unknown>";
sed -i 's/\\(foo\\)/[\\1]/g' config.yml && git diff --stat
const { a = 1, b: { c = 2 } = {} } = input ?? {};
curl -sSL https://example.com/api | jq '.data[] | .id'
tar -czf backup-$(date +%Y%m%d).tar.gz ~/work --exclude='*.tmp'
x **= 2; y >>>= 3; z ^= mask; n &= ~0xF0;
awk -F',' '$3 > 100 { sum += $3 } END { print sum }' data.csv
const pattern = /\\b(\\w+)\\s+\\1\\b/g; text.replace(pattern, "$1");
chmod 755 build.sh && ./build.sh --env=prod --verbose 2>&1 | tee log
type Result<T, E = Error> = { ok: true; value: T } | { ok: false; err: E };
rsync -avz --delete ./dist/ user@host:/var/www/ --exclude '.*'
printf '%-12s|%6.2f|%s\\n' "$name" "$rate" "\${flag:-none}"
const deep = { a: [1, { b: [2, { c: 3 }] }] }; deep.a[1].b[1].c++;
git log --oneline --graph --decorate | head -20
if (!(key in map) || map[key] === undefined) map[key] = [];
echo "\${arr[@]}" | tr ' ' '\\n' | sort -nr | uniq -c
const sig = \`\${method}:\${path}:\${JSON.stringify(body)}\`;
test -d "$dir" || mkdir -p "$dir" && cd "$dir" || exit 1
arr.sort((a, b) => (a.k > b.k) - (a.k < b.k)) ;
sudo systemctl restart nginx && sudo journalctl -u nginx -f
const ptr = &node->next; *ptr = malloc(sizeof(struct Node));
/\\$\\{([^}]+)\\}/g.exec(template)?.[1] ?? "";
for f in *.{js,ts,tsx}; do npx prettier --write "$f"; done
let n = 1_000_000n; n **= 2n; console.log(n % 97n);
kubectl get pods -o json | jq -r '.items[].metadata.name'
const [, ...rest] = str.split(/[;,\\s]+/).filter(Boolean);
ln -s "$(pwd)/bin/tool" /usr/local/bin/tool 2>/dev/null || true
if ((flags >> 4) & 0b1010) emit("~mask", flags ^ 0xFF);
head -n +5 file.txt | tail -c -2 >> out.log 2>&1
const fn = (a) => (b) => (c) => a + b + c; fn(1)(2)(3);
diff <(sort a.txt) <(sort b.txt) | grep '^[<>]'
obj[Symbol.iterator] = function* () { yield* this.items; };
export VAR="a b c"; IFS=' ' read -ra parts <<< "$VAR"
const ok = /^(?:\\+?\\d{1,3})?[-. ]?\\(?\\d{3}\\)?/.test(phone);
npm run build -- --mode=production && du -sh dist/*
while read -r line; do echo "\${line//old/new}"; done < in.txt
const bits = (~x & 0xFFFF) >>> 0; return bits.toString(2);
cp -r src/{components,styles,utils} backup/ && echo "ok"
match = s.match(/(?<year>\\d{4})-(?<mon>\\d{2})/)?.groups;
set -euo pipefail; trap 'echo "failed on line $LINENO"' ERR
const q = \`SELECT * FROM t WHERE id = \${id} LIMIT 1\`;
jq '.[] | select(.n > 10) | {id, n}' < data.json > big.json
a ||= b; c &&= d; e ??= f; g += h ?? 0;
chown -R "$USER:$USER" ~/.config && chmod 600 ~/.ssh/*
const esc = str.replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&");
xargs -0 -I{} mv {} ./archive/ < <(find . -name '*.bak' -print0)
if [ "$?" -ne 0 ]; then echo "exit=$?" >&2; exit 1; fi
const u8 = new Uint8Array([0x1F, 0xA0, 0b1010, 0o777]);
awk 'NR%2==0' file | paste -sd',' - | fold -w 60
type Keys = keyof typeof obj; type V = (typeof obj)[Keys];
git rebase -i HEAD~3 && git push --force-with-lease origin HEAD
const re2 = /[^a-z0-9\\-_.~]/gi; encodeURIComponent(s);
tail -f /var/log/*.log | grep --line-buffered -i 'error\\|warn'
let p = &arr[i][j]; p += stride; *p = (*p << 1) ^ key;
echo "\${#array[@]}" && unset 'array[2]' && declare -p array
function f<T extends { id: string }>(xs: T[]): Map<string, T> {}
PGPASSWORD="$PW" psql -h db -U app -c '\\dt' | head
const n2 = Number.parseInt("0xFF", 16) >>> 0;
mkfifo /tmp/pipe && (cat < /tmp/pipe &) && echo hi > /tmp/pipe
~/.local/bin/tool --flag=-1 --set 'a.b.c=[1,2]' --dry-run
const deepGet = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
sort -t'|' -k2,2nr data.psv | awk -F'|' '{print $2"\\t"$1}'
if (!(obj instanceof Map) && !(obj instanceof Set)) return {...obj};
openssl rand -base64 32 | tr -d '\\n' > .secret && chmod 400 .secret
const mixin = (B) => class extends B { tag = "<mixed>"; };
grep -oP '(?<=href=")[^"]+' page.html | sort | uniq -c | sort -nr
let acc = 0; for (const [, v] of m) acc ^= v & 0x7F;
du -a . | sort -nr | head -n 20 | awk '{printf "%8s %s\\n", $1, $2}'
const tpl = (s, ...v) => s.raw.map((x, i) => x + (v[i] ?? "")).join("");
cut -d: -f1,6 /etc/passwd | grep -v '/nologin$'
if (typeof x === "symbol" || typeof x === "bigint") return String(x);
ssh -o StrictHostKeyChecking=no user@host 'uptime; df -h /'
const flat = arr.flatMap(({ a, ...rest }) => [a, rest]);
nl -ba file.txt | sed -n '10,20p' | expand -t4
class A { #secret = 1; static [Symbol.hasInstance](x) { return true; } }
trap 'rm -f "$tmp"' EXIT; tmp=$(mktemp) && echo ok > "$tmp"
const bad = /^(a+)+$/; // catastrophic backtracking, do not ship
yes | head -5 | xargs -n1 printf '[%s]\\n'
let v = (a ?? b) ?? (c || d); v ??= "<none>";
sed -E 's/([0-9]{4})-([0-9]{2})/\\2\\/\\1/' dates.txt
await import(/* webpackChunkName: "x" */ "./mod.js");
comm -13 <(sort a) <(sort b) | tr -d '\\r' | wc -l
const proxy = new Proxy({}, { get: (_, k) => String(k).toUpperCase() });
install -Dm644 ./etc/app.conf "\${DESTDIR}/etc/app.conf"
if (x & (x - 1)) return false; // not a power of two
awk 'BEGIN{FS=OFS="\\t"} {$2=toupper($2)}1' in.tsv > out.tsv
const key = \`\${ns}::\${id}#\${rev}\`; store.set(key, payload);
grep -c '' <<<"$(printf 'a\\nb\\nc\\n')"
type DeepPartial<T> = { [K in keyof T]?: DeepPartial<T[K]> };
env -i PATH=/usr/bin HOME="$HOME" /bin/sh -c 'echo $PATH'
const [x = 0, [y = 0] = []] = coords ?? [];
pandoc -f markdown -t html5 --toc < doc.md | tidy -q -i
let hash = 5381; for (const c of s) hash = ((hash << 5) + hash) ^ c;
basename "\${0%.*}" && dirname "$(readlink -f "$0")"
const same = JSON.stringify(a) === JSON.stringify(b);
ip -4 addr | awk '/inet /{split($2,a,"/"); print a[1]}'
if (!/^[\\w.+-]+@[\\w-]+\\.[\\w.]{2,}$/.test(addr)) reject();
make -j"$(nproc)" CFLAGS='-O2 -Wall -Wextra' 2>&1 | tail -30
const out = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v]));
zcat logs/*.gz | grep -F '"status":500' | jq -c '.req.path' | uniq -c
let mask2 = ~(~0 << n); x = (x >> p) & mask2;
printf '%s\\0' "\${files[@]}" | xargs -0 sha256sum | sort
const el = /** @type {HTMLInputElement} */ (document.getElementById("i"));
sudo -u www-data bash -c 'umask 002 && touch /srv/www/.keep'
for ((i = 0; i < \${#s}; i++)); do printf '%s' "\${s:i:1}"; done
const seen = new Set(); arr = arr.filter((x) => !seen.has(x) && seen.add(x));
git diff --name-only HEAD~1 | grep -E '\\.(ts|tsx)$' | xargs eslint
let out2 = s.replace(/[<>&"']/g, (c) => ENTITIES[c] ?? c);
tr -cd '[:print:]\\n' < raw.txt | sed '/^$/d' > clean.txt
export const re3 = new RegExp(\`^\${prefix}[/-]\\\\d+$\`, "u");
nc -z -w2 "$host" "$port" && echo "open" || echo "closed"
const bytes2 = Array.from(buf, (b) => b.toString(16).padStart(2, "0"));
stat -c '%a %U:%G %n' ~/.ssh/* | column -t
if (a <=> b) {} // not JS; in Ruby and PHP this is the spaceship
paste -d'|' <(seq 1 5) <(seq 6 10) | tr '|' '\\t'
const matrix = [[1, 0], [0, 1]].map(([a, b]) => [b, a]);
rg -n --glob '!node_modules' '\\bFIXME\\b' . | head -40
let bigN = (1n << 64n) - 1n; console.log(bigN.toString(16));
dd if=/dev/urandom of=rand.bin bs=1M count=4 status=none
const safe = (o) => new Proxy(o, { set: () => { throw new Error(); } });
alias ll='ls -lah --color=auto' && complete -F _cd cd
`
