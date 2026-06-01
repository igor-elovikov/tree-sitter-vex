/**
 * @file Houdini VEX
 * @author Igor Elovikov <igor.elovikov@gmail.com>
 * @license MIT
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const PREC = {
  COMMA: 1,
  ASSIGN: 2,
  TERNARY: 3,
  OR: 4,
  AND: 5,
  BIT_OR: 6,
  BIT_XOR: 7,
  BIT_AND: 8,
  EQUAL: 9,
  RELATIONAL: 10,
  SHIFT: 11,
  ADD: 12,
  MULTIPLY: 13,
  UNARY: 14,
  POSTFIX: 15,
  CAST: 14,
  MEMBER: 16,
};

const primitive_types = [
  "int",
  "float",
  "vector2",
  "vector",
  "vector4",
  "matrix2",
  "matrix3",
  "matrix",
  "string",
  "dict",
  "void",
  "bsdf",
];

export default grammar({
  name: "vex",

  extras: ($) => [/\s/, $.comment],

  word: ($) => $.identifier,

  conflicts: ($) => [
    [$._expression, $.type_identifier],
    [$.parameter_declarator, $.type_identifier],
  ],

  supertypes: ($) => [$._expression, $._statement, $._top_level_item, $._type],

  rules: {
    // ── Top level ──────────────────────────────────────────────
    source_file: ($) => repeat($._top_level_item),

    _top_level_item: ($) =>
      choice(
        $.function_declaration,
        $.struct_declaration,
        $._statement,
        $.preprocessor,
      ),

    // ── Preprocessor ──────────────────────────────────────────
    preprocessor: ($) =>
      seq(
        "#",
        field(
          "directive",
          alias(
            choice(
              "include",
              "define",
              "undef",
              "ifdef",
              "ifndef",
              "if",
              "else",
              "elif",
              "endif",
              "pragma",
              "error",
              "warning",
            ),
            $.preprocessor_directive,
          ),
        ),
        optional(
          field(
            "argument",
            alias(token.immediate(/[^\n]+/), $.preprocessor_arg),
          ),
        ),
        token.immediate(/\n/),
      ),

    // ── Comments ──────────────────────────────────────────────
    comment: ($) =>
      token(
        choice(seq("//", /[^\n]*/), seq("/*", /[^*]*\*+([^/*][^*]*\*+)*/, "/")),
      ),

    // ── Functions ─────────────────────────────────────────────
    // VEX: optional `function` keyword, return type, name, params
    // func(int x, y) — x and y share `int`
    // func(int x; int y) — semicolons separate type groups
    function_declaration: ($) =>
      seq(
        optional("function"),
        field("return_type", $._type),
        field("name", $.identifier),
        field("parameters", $.parameter_list),
        field("body", $.block),
      ),

    parameter_list: ($) =>
      seq(
        "(",
        optional(seq($.parameter_group, repeat(seq(";", $.parameter_group)))),
        ")",
      ),

    // A parameter group shares a single type: `int x, y, z`
    parameter_group: ($) =>
      seq(
        optional(choice("export", "const")),
        optional(field("type", $._type)),
        field("declarator", $.parameter_declarator),
        repeat(seq(",", field("declarator", $.parameter_declarator))),
      ),

    parameter_declarator: ($) =>
      seq(
        field("name", $.identifier),
        optional(field("array", $.array_declarator)),
      ),

    array_declarator: (_$) => seq("[", "]"),

    // ── Structs ───────────────────────────────────────────────
    struct_declaration: ($) =>
      seq(
        "struct",
        field("name", $.identifier),
        "{",
        repeat(choice($.struct_field, $.function_declaration)),
        "}",
        ";",
      ),

    struct_field: ($) =>
      seq(
        field("type", $._type),
        field("name", $.identifier),
        optional(field("array", $.array_declarator)),
        optional(seq("=", field("default", $._expression))),
        ";",
      ),

    // ── Types ─────────────────────────────────────────────────
    _type: ($) => choice($.primitive_type, $.type_identifier, $.array_type),

    primitive_type: (_$) => choice(...primitive_types),

    type_identifier: ($) => $.identifier,

    array_type: ($) =>
      seq(choice($.primitive_type, $.type_identifier), "[", "]"),

    // ── Statements ────────────────────────────────────────────
    _statement: ($) =>
      choice(
        $.block,
        $.expression_statement,
        $.declaration_statement,
        $.if_statement,
        $.while_statement,
        $.do_while_statement,
        $.for_statement,
        $.foreach_statement,
        $.return_statement,
        $.break_statement,
        $.continue_statement,
        $.empty_statement,
      ),

    block: ($) => seq("{", repeat($._statement), "}"),

    expression_statement: ($) => seq($._expression, ";"),

    declaration_statement: ($) =>
      seq(
        optional("export"),
        field("type", $._type),
        $.variable_declarator,
        repeat(seq(",", $.variable_declarator)),
        ";",
      ),

    variable_declarator: ($) =>
      seq(
        field("name", $.identifier),
        optional(field("array", $.array_declarator)),
        optional(seq("=", field("value", $._expression))),
      ),

    if_statement: ($) =>
      prec.right(
        seq(
          "if",
          field("condition", $.parenthesized_expression),
          field("consequence", $._statement),
          optional(seq("else", field("alternative", $._statement))),
        ),
      ),

    while_statement: ($) =>
      seq(
        "while",
        field("condition", $.parenthesized_expression),
        field("body", $._statement),
      ),

    do_while_statement: ($) =>
      seq(
        "do",
        field("body", $._statement),
        "while",
        field("condition", $.parenthesized_expression),
        ";",
      ),

    // C-style: for(init; cond; update)
    // Range-based: for(type name : iterable)
    for_statement: ($) =>
      seq(
        "for",
        "(",
        choice(
          seq(
            field("init", optional($._for_init)),
            ";",
            field("condition", optional($._expression)),
            ";",
            field("update", optional($._expression)),
          ),
          seq(
            field("type", $._type),
            field("name", $.identifier),
            ":",
            field("iterable", $._expression),
          ),
        ),
        ")",
        field("body", $._statement),
      ),

    _for_init: ($) =>
      choice(
        seq(
          field("type", $._type),
          $.variable_declarator,
          repeat(seq(",", $.variable_declarator)),
        ),
        $._expression,
      ),

    // foreach(int val; array) or foreach(int idx, val; array)
    foreach_statement: ($) =>
      seq(
        "foreach",
        "(",
        optional(
          seq(field("index_type", $._type), field("index", $.identifier), ";"),
        ),
        field("value_type", $._type),
        field("value", $.identifier),
        ";",
        field("array", $._expression),
        ")",
        field("body", $._statement),
      ),

    return_statement: ($) =>
      seq("return", optional(field("value", $._expression)), ";"),

    break_statement: (_$) => seq("break", ";"),

    continue_statement: (_$) => seq("continue", ";"),

    empty_statement: (_$) => ";",

    // ── Expressions ───────────────────────────────────────────
    _expression: ($) =>
      choice(
        $.identifier,
        $.number_literal,
        $.string_literal,
        $.unary_expression,
        $.binary_expression,
        $.ternary_expression,
        $.assignment_expression,
        $.update_expression,
        $.cast_expression,
        $.call_expression,
        $.subscript_expression,
        $.member_expression,
        $.parenthesized_expression,
        $.initializer_list,
        $.attribute_access,
      ),

    parenthesized_expression: ($) => seq("(", $._expression, ")"),

    // ── Geometry attributes ───────────────────────────────────
    // Snippet syntax: v@P, f@mass, i@id, @Cd (untyped)
    // Hints: f(float), i(int), v(vector), p(vector4),
    //        u(vector2), 2(vector2), 3(vector), 4(vector4),
    //        s(string), d(dict)
    attribute_access: ($) =>
      choice(
        seq(
          field(
            "type_hint",
            alias(
              token(
                seq(
                  choice("f", "i", "v", "p", "u", "2", "3", "4", "s", "d"),
                  "@",
                ),
              ),
              $.attribute_type_hint,
            ),
          ),
          field("name", alias(token.immediate(/[a-zA-Z_]\w*/), $.identifier)),
        ),
        seq(
          "@",
          field("name", alias(token.immediate(/[a-zA-Z_]\w*/), $.identifier)),
        ),
      ),

    // ── Unary / Update ────────────────────────────────────────
    unary_expression: ($) =>
      prec.left(
        PREC.UNARY,
        choice(
          seq(
            field("operator", choice("-", "!", "~")),
            field("operand", $._expression),
          ),
        ),
      ),

    update_expression: ($) =>
      choice(
        prec.left(
          PREC.POSTFIX,
          seq(
            field("operand", $._expression),
            field("operator", choice("++", "--")),
          ),
        ),
        prec.right(
          PREC.UNARY,
          seq(
            field("operator", choice("++", "--")),
            field("operand", $._expression),
          ),
        ),
      ),

    // ── Binary ────────────────────────────────────────────────
    binary_expression: ($) => {
      /** @type {Array<[string | string[], number]>} */
      const table = [
        [["||"], PREC.OR],
        [["&&"], PREC.AND],
        [["|"], PREC.BIT_OR],
        [["^"], PREC.BIT_XOR],
        [["&"], PREC.BIT_AND],
        [["==", "!="], PREC.EQUAL],
        [["<", ">", "<=", ">="], PREC.RELATIONAL],
        [["<<", ">>"], PREC.SHIFT],
        [["+", "-"], PREC.ADD],
        [["*", "/", "%"], PREC.MULTIPLY],
      ];

      return choice(
        ...table.map(([ops, prec_val]) =>
          prec.left(
            prec_val,
            seq(
              field("left", $._expression),
              // @ts-ignore
              field("operator", ops.length > 1 ? choice(...ops) : ops[0]),
              field("right", $._expression),
            ),
          ),
        ),
      );
    },

    // ── Ternary ───────────────────────────────────────────────
    ternary_expression: ($) =>
      prec.right(
        PREC.TERNARY,
        seq(
          field("condition", $._expression),
          "?",
          field("consequence", $._expression),
          ":",
          field("alternative", $._expression),
        ),
      ),

    // ── Assignment ────────────────────────────────────────────
    assignment_expression: ($) =>
      prec.right(
        PREC.ASSIGN,
        seq(
          field("left", $._expression),
          field(
            "operator",
            choice(
              "=",
              "+=",
              "-=",
              "*=",
              "/=",
              "%=",
              "<<=",
              ">>=",
              "&=",
              "|=",
              "^=",
            ),
          ),
          field("right", $._expression),
        ),
      ),

    // ── Cast ──────────────────────────────────────────────────
    // VEX supports both (type)expr and type(expr) style casts
    cast_expression: ($) =>
      prec(
        PREC.CAST,
        choice(
          seq("(", field("type", $._type), ")", field("value", $._expression)),
          seq(field("type", $._type), "(", field("value", $._expression), ")"),
        ),
      ),

    // ── Call / subscript / member ──────────────────────────────
    call_expression: ($) =>
      prec(
        PREC.POSTFIX,
        seq(
          field("function", $._expression),
          "(",
          field("arguments", optional($.argument_list)),
          ")",
        ),
      ),

    argument_list: ($) => seq($._expression, repeat(seq(",", $._expression))),

    subscript_expression: ($) =>
      prec(
        PREC.POSTFIX,
        seq(
          field("object", $._expression),
          "[",
          field("index", $._expression),
          "]",
        ),
      ),

    // Struct members: dot for fields, -> for method calls
    member_expression: ($) =>
      prec.left(
        PREC.MEMBER,
        seq(
          field("object", $._expression),
          field("operator", choice(".", "->")),
          field("member", $.identifier),
        ),
      ),

    // ── Initializer list ──────────────────────────────────────
    // { 1, 2, 3 }
    initializer_list: ($) =>
      seq("{", $._expression, repeat(seq(",", $._expression)), "}"),

    // ── Literals ──────────────────────────────────────────────
    number_literal: (_$) =>
      token(
        choice(
          // Hex
          /0[xX][0-9a-fA-F]+/,
          // Octal
          /0[0-7]+/,
          // Float / int, optional `f` suffix
          /[0-9]+(\.[0-9]*)?([eE][+-]?[0-9]+)?f?/,
          /\.[0-9]+([eE][+-]?[0-9]+)?f?/,
        ),
      ),

    string_literal: ($) =>
      seq(
        '"',
        repeat(
          choice(
            alias(token.immediate(prec(1, /[^"\\]+/)), $.string_content),
            $.escape_sequence,
          ),
        ),
        '"',
      ),

    escape_sequence: (_$) =>
      token.immediate(
        seq("\\", choice(/['"\\abfnrtv]/, /[0-7]{1,3}/, /x[0-9a-fA-F]{1,2}/)),
      ),

    // Single-quote strings for channel references
    // e.g., ch('parm')
    // NOTE: VEX doesn't truly have single-quote strings,
    // but backtick expressions exist — kept simple here.

    identifier: (_$) => /[a-zA-Z_]\w*/,
  },
});
