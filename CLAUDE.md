# tree-sitter-vex

Tree-sitter grammar for Houdini VEX (VFX EXpressions language).

## Grammar overview

VEX is C-like with these key differences:

### Functions
- Optional `function` keyword before declaration
- Parameter groups share a type: `func(int x, y)` — both are `int`
- Semicolons separate groups: `func(float a, b; vector c)`
- Parameters support `export`/`const` qualifiers

### Structs
- Declared with `struct Name { ... };`
- Can contain fields (with optional defaults) and method declarations
- Methods are called with `->` operator (e.g. `s->getVal()`)
- Field access uses `.`

### Geometry attributes (snippet context)
- Syntax: `@name` (untyped) or `hint@name` (typed)
- Type hints: `f`(float), `i`(int), `v`(vector), `p`(vector4), `u`(vector2), `2`(vector2), `3`(vector), `4`(vector4), `s`(string), `d`(dict)
- The hint+`@` is lexed as a single token to avoid ambiguity with identifiers

### Types
- Primitives: `int`, `float`, `vector2`, `vector`, `vector4`, `matrix2`, `matrix3`, `matrix`, `string`, `dict`, `void`, `bsdf`
- Array types: `int[]`, `float[]`, etc.

### Other
- Both cast styles: `(float)x` and `float(x)`
- `foreach` with optional index: `foreach(int i; int val; array)`
- `for` C-style and range-based (C++ style): `for(string g : groups)`
- Preprocessor: `#include`, `#define`, `#ifdef`, etc.
- Initializer lists: `{1, 2, 3}`

## Data files

- `vex-functions.json` — JSON array of all built-in VEX function names (~1099), extracted from `$HFS/houdini/help/vex.zip` using `extract_vex_functions.py`.

## Build

```sh
npx tree-sitter generate
```

## Test

```sh
npm test
```

Runs `test_parse.sh` which generates the parser and parses `test.vex` (plus any `test/*.vex` files). Files named `*_error*.vex` are expected to fail parsing.
