/**
 * MAM Tokenizer Markdown prose punctuation tests.
 *
 * `#` and `|` are structural only at line start (heading/table). Mid-sentence
 * they are ordinary Markdown prose, so `C#`, `issue #123`, and `a | b` must
 * not produce UNEXPECTED_CHARACTER lexer errors.
 */

import { describe, it, expect } from 'vitest';
import { tokenize, TokenType } from '../../src/lexer/index.js';
import { parseMAM } from '../../src/index.js';

function unexpectedCharacters(input: string) {
  return tokenize(input).errors.filter((e) => e.code === 'UNEXPECTED_CHARACTER');
}

describe('Tokenizer Markdown prose punctuation', () => {
  it('accepts inline hashes in prose', () => {
    expect(unexpectedCharacters('Explain C# and issue #123 clearly.')).toHaveLength(0);
    const text = tokenize('issue #123').tokens
      .filter((token) => token.type === TokenType.TEXT)
      .map((token) => token.value)
      .join('');
    expect(text).toContain('#123');
  });

  it('accepts pipes in prose', () => {
    expect(unexpectedCharacters('Use a | b as alternatives.')).toHaveLength(0);
  });

  it('accepts exclamation marks and single tildes in prose', () => {
    expect(unexpectedCharacters('Hello! ~5 times faster.')).toHaveLength(0);
    const text = tokenize('Hello! ~5').tokens
      .filter((token) => token.type === TokenType.TEXT)
      .map((token) => token.value)
      .join('');
    expect(text).toContain('Hello!');
    expect(text).toContain('~5');
  });

  it('still recognizes images and strikethrough inline syntax', () => {
    expect(unexpectedCharacters('![alt](img.png) and ~~old~~')).toHaveLength(0);
  });

  it('still recognizes headings and tables at line start', () => {
    const heading = tokenize('## Purpose\n\nText.\n').tokens;
    expect(heading.some((token) => token.type === TokenType.HEADING_2)).toBe(true);

    const table = tokenize('| A | B |\n|---|---|\n| 1 | 2 |\n').tokens;
    expect(table.some((token) => token.type === TokenType.TABLE_PIPE)).toBe(true);
  });

  it('parses a document with prose punctuation without lexer errors', () => {
    const input = `---
id: punctuation
name: Punctuation
version: 2.0.0
type: module
author: Test
description: Prose punctuation.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags: [test]
---

# Punctuation

## Purpose

Mention C#, issue #123, a | b, Wow!, and ~5 in plain Markdown prose.
`;
    const result = parseMAM(input);
    const lexerErrors = result.errors.filter((e) => e.code === 'UNEXPECTED_CHARACTER');
    expect(lexerErrors).toHaveLength(0);
  });
});
