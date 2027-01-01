#!/usr/bin/env python3
"""deb2 の Caddy サイト設定(deb2/time-j.net.caddy)を public/_redirects から書き出す。

usage: python3 tools/make_caddy.py public/_redirects > deb2/time-j.net.caddy
配置先は deb2 の /etc/caddy/sites/time-j.net.caddy(Caddy 全体の設定は aiai の持ち場)。
"""
import re
import sys

LISTEN = "time-j.net, www.time-j.net"
ROOT = "/srv/timej/www"
TLS = "tls /etc/caddy/certs/time-j.net.pem /etc/caddy/certs/time-j.net.key"

rows = [l.split() for l in open(sys.argv[1], encoding="utf-8") if l.strip() and not l.startswith("#")]
exact = {c: [(a, b) for a, b, k in rows if k == c and "*" not in a] for c in ("301", "302")}
stars = [(a, b, k) for a, b, k in rows if "*" in a]
assert all(a.endswith("*") and a.count("*") == 1 for a, b, k in stars), stars

o = ["# time-j.net on deb2 (/etc/caddy/sites/time-j.net.caddy): static files, the same addresses as the old site.",
     '# Cloudflare is in front; the certificate is self-signed (SSL/TLS mode "Full").',
     "# Written by tools/make_caddy.py from public/_redirects; edit that script, not this file.",
     f"{LISTEN} {{", f"\t{TLS}", f"\troot * {ROOT}", "\tencode zstd gzip", "\theader -Server",
     "\tlog {", "\t\toutput file /var/log/caddy/time-j-access.log {", "\t\t\troll_size 20mb", "\t\t\troll_keep 5", "\t\t}", "\t}"]
# map compares the path as written; the path matcher of Caddy ignores case, and would send /About to itself
for c, r in exact.items():
    if not r:
        continue
    o += [f"\tmap {{path}} {{to{c}}} {{"] + [f"\t\t{a} {b}" for a, b in r] + ['\t\tdefault ""', "\t}",
          f"\t@to{c} vars_regexp {{to{c}}} .", f"\tredir @to{c} {{to{c}}} {c}"]
# 前方一致(_redirects の * と :splat)は正規表現で。大文字小文字は区別する
for n, (a, b, k) in enumerate(stars, 1):
    prefix = re.escape(a[:-1])
    o += [f"\t@prefix{n} path_regexp prefix{n} ^{prefix}(.+)$",
          f"\tredir @prefix{n} {b.replace(':splat', '{re.prefix%d.1}' % n)} {k}"]
o += [
      "\t# the old site did not care about the case of WorldTime, and links to it as /worldTime/ itself",
      "\t@worldtime {", "\t\tpath_regexp worldtime ^/(?i:worldtime)/(.+)$", "\t\tnot path_regexp ^/WorldTime/", "\t}",
      "\tredir @worldtime /WorldTime/{re.worldtime.1} 301",
      "\t@hidden path /_redirects", "\terror @hidden 404",
      '\theader ?Cache-Control "no-cache"',
      "\t@assets path /assets/* /Images/* /favicon.ico", '\theader @assets Cache-Control "public, max-age=86400"',
      "\t# the files of the app links (worldtime app), as JSON like the old site; the Apple one has no extension",
      "\t@aasa path /.well-known/apple-app-site-association",
      '\theader @aasa Content-Type "application/json"',
      "\t# the Android app (APK) at /app/download/ (K25). The files live in /srv/timej/download, outside the site,",
      "\t# so that rsync --delete of the site does not remove them. Give each version its own file name (Cloudflare caches .apk).",
      "\t# Only an existing file gets the APK headers; a missing one is the usual 404 page (aiai checked on deb2, 2027-01-01)",
      "\thandle_path /app/download/* {", "\t\troot * /srv/timej/download", "\t\t@apk file",
      '\t\theader @apk Content-Type "application/vnd.android.package-archive"',
      '\t\theader @apk Cache-Control "public, max-age=86400"', "\t\tfile_server", "\t}",
      "\t# the page at the address without a slash, as the old site has it, and without a redirect",
      "\ttry_files {path} {path}/index.html", "\tfile_server",
      f"\thandle_errors {{", f"\t\troot * {ROOT}", "\t\trewrite * /404.html", "\t\tfile_server", "\t}", "}"]
print("\n".join(o))
