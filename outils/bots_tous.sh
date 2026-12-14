#!/usr/bin/env bash
# Runs the campaign bot for every order and difficulty. Output: /tmp/gladius-bots.txt
cd "$(dirname "$0")/.." || exit 1
NODE="$HOME/.nvm/versions/node/v22.12.0/bin/node"
OUT=/tmp/gladius-bots.txt
: > "$OUT"
for combo in "sagittarius normal BA" "miles normal BB" "custos facile AA" "custos difficile AB" "sagittarius difficile BB" "miles difficile AA" "custos normal AB accroupi" "sagittarius difficile BA accroupi" "miles normal AA accroupi"; do
  set -- $combo
  timeout 200 "$NODE" outils/bot.mjs "$1" "$2" "$3" ${4:-} >> "$OUT" 2>&1
  echo "--- fin $combo (code $?)" >> "$OUT"
done
echo "TERMINE" >> "$OUT"
