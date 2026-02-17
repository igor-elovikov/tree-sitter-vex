#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
NC='\033[0m'

PASS=0
FAIL=0
ERRORS=""

parse_file() {
    local file="$1"
    local expect_error="${2:-false}"
    local name
    name="$(basename "$file")"

    output=$(npx tree-sitter parse "$file" 2>&1) || true

    has_error=false
    if echo "$output" | grep -qE '^\(ERROR|ERROR \[|MISSING' || echo "$output" | grep -q 'Parse:.*ERROR'; then
        has_error=true
    fi

    if [ "$expect_error" = "true" ]; then
        if [ "$has_error" = "true" ]; then
            printf "${GREEN}PASS${NC} %s (expected error)\n" "$name"
            PASS=$((PASS + 1))
        else
            printf "${RED}FAIL${NC} %s (expected error but parsed ok)\n" "$name"
            FAIL=$((FAIL + 1))
            ERRORS="${ERRORS}\n--- ${name} ---\nExpected parse error but got none\n"
        fi
    else
        if [ "$has_error" = "true" ]; then
            printf "${RED}FAIL${NC} %s\n" "$name"
            FAIL=$((FAIL + 1))
            error_lines=$(echo "$output" | grep -E 'ERROR|MISSING' | head -5)
            ERRORS="${ERRORS}\n--- ${name} ---\n${error_lines}\n"
        else
            printf "${GREEN}PASS${NC} %s\n" "$name"
            PASS=$((PASS + 1))
        fi
    fi
}

echo "Generating parser..."
npx tree-sitter generate 2>&1 | grep -v Warning || true
echo ""

echo "Running parse tests..."
echo "─────────────────────────────────────"

# Parse main test file
parse_file "test.vex"

# Parse any extra test files in test/ directory
if [ -d "test" ]; then
    for f in test/*.vex; do
        [ -f "$f" ] || continue
        expect="false"
        if [[ "$f" == *"_error"* ]]; then
            expect="true"
        fi
        parse_file "$f" "$expect"
    done
fi

echo "─────────────────────────────────────"
TOTAL=$((PASS + FAIL))
printf "Results: ${GREEN}%d passed${NC}, ${RED}%d failed${NC}, %d total\n" "$PASS" "$FAIL" "$TOTAL"

if [ -n "$ERRORS" ]; then
    echo ""
    printf "${YELLOW}Errors:${NC}"
    printf "$ERRORS"
    echo ""
fi

exit "$FAIL"
