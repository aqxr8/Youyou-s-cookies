#!/bin/sh
# Run from the site's root folder (where index.html is). Adds Youyou to every page that has a body, once.
for f in *.html; do
  case "$f" in admin.html|offline.html|google*.html) continue;; esac
  grep -q youyou-chat.js "$f" && continue
  sed -i 's#</body>#<link rel="stylesheet" href="assets/css/youyou-chat.css">\n<script src="assets/js/youyou-chat.js" defer></script>\n</body>#' "$f"
  echo "added to $f"
done
