#!/bin/sh
# Package committed branches and verified public PDFs. Never archive the checkout.
set -eu
umask 077
cd "$(git rev-parse --show-toplevel)"

if [ -n "$(git status --porcelain)" ]; then
  echo "The working tree has changes. Review them before packaging committed work." >&2
  exit 1
fi
git symbolic-ref -q HEAD >/dev/null || { echo "Check out a branch first." >&2; exit 1; }
if [ -n "$(git log --branches -1 --format=%H -- ':(glob)**/.env*' ':(exclude,glob)**/.env.example')" ]; then
  echo "An environment file appears in branch history. Review it before transferring." >&2
  exit 1
fi
set -- apps/gateway/.catalog/pdf/*.pdf
if [ "$#" -lt 47 ]; then
  echo "The initial release needs 47 cached PDFs. Check apps/gateway/.catalog/pdf." >&2
  exit 1
fi
output="$HOME/Downloads/USA-Goals-Move-$(git rev-parse --short HEAD).zip"
stage=$(mktemp -d "$HOME/Downloads/.usagoals-move.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
move="$stage/USA-Goals-Move"
mkdir -p "$move/pdf"
git bundle create "$move/usagoals-labs.bundle" --branches HEAD
git bundle verify "$move/usagoals-labs.bundle" >/dev/null
git show HEAD:README.md > "$move/README.md"

for file in "$@"; do
  if [ ! -f "$file" ] || [ -L "$file" ] || [ "$(head -c 5 "$file")" != '%PDF-' ]; then
    echo "Missing or invalid cached PDF. Check apps/gateway/.catalog/pdf." >&2
    exit 1
  fi
  name=${file##*/}
  cp -X "$file" "$move/pdf/$name"
  digest=$(shasum -a 256 "$move/pdf/$name")
  if [ "$name" != "${digest%% *}.pdf" ]; then
    echo "A cached PDF does not match its content hash." >&2
    exit 1
  fi
done

cd "$move"
shasum -a 256 README.md usagoals-labs.bundle pdf/*.pdf > SHA256SUMS
cd "$stage"
zip -q -X -r move.zip USA-Goals-Move
chmod 600 move.zip
# Link only if the destination is new. Never update an existing archive in place.
ln move.zip "$output"
echo "Created $output"
