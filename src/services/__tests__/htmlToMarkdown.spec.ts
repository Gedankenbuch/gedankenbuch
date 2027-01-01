import { describe, expect, it } from 'vitest'
import { marked } from 'marked'
import { htmlToMarkdown } from '../htmlToMarkdown'

/** The words a Markdown reader shows. */
function shown(markdown: string): string {
  const doc = new DOMParser().parseFromString(marked.parse(markdown, { async: false }), 'text/html')
  return doc.body.textContent!.trim()
}

describe('htmlToMarkdown', () => {
  it('writes what the editor can format', () => {
    expect(
      htmlToMarkdown(
        '<h2>Day one</h2><p><strong>Bold</strong>, <em>it</em>alic, <s>gone</s>, <u>under</u>, <code>a_b</code><br>next line</p>' +
          '<ul><li><p>one</p></li><li><p>two</p><ul><li><p>inner</p></li></ul></li></ul>' +
          '<ol start="3"><li><p>three</p></li><li><p>four</p></li></ol>' +
          '<blockquote><p>said</p></blockquote><hr><pre><code>x *y*</code></pre>',
      ),
    ).toBe(`## Day one

**Bold**, *it*alic, ~~gone~~, <u>under</u>, \`a_b\`  
next line

- one
- two
  - inner

3. three
4. four

> said

---

\`\`\`
x *y*
\`\`\``)
  })

  it('keeps empty lines the writer left', () => {
    expect(htmlToMarkdown('<p>a</p><p></p><p></p><p>b</p><p>c</p><p></p>')).toBe('a\n\n\n\nb\n\nc')
  })

  it('writes bare text of early entries', () => {
    expect(htmlToMarkdown('one<br>two')).toBe('one  \ntwo')
    expect(htmlToMarkdown('')).toBe('')
  })

  it('keeps web links, drops others and anything active', () => {
    expect(
      htmlToMarkdown(
        '<p><a href="https://a.example/x_y">https://a.example/x_y</a> <a href="https://b.example">b</a> ' +
          '<a href="javascript:x()">c</a> <a href="#E-1">d</a></p><script>alert(1)</script>',
      ),
    ).toBe('<https://a.example/x_y> [b](https://b.example) c d')
  })

  it.each([
    '# no heading',
    '- no list',
    '+ no list',
    '1. no list',
    '1) no list',
    '> no quote',
    '*stars* and _lines_ and `ticks`',
    'a <b>tag</b> & &amp; &#35;',
    '~~kept~~ [[no link]] [x](y) ![z](w)',
    '---',
    '===',
    '~~~ a\\~~b',
    '\\ back\\slash \\*',
    'snake_case_word 3 * 4 * 5',
  ])('keeps the plain text %s as it is', (text) => {
    const p = document.createElement('p')
    p.textContent = text
    const markdown = htmlToMarkdown(p.outerHTML)
    expect(shown(markdown)).toBe(text)
    expect(marked.parse(markdown, { async: false })).toMatch(/^<p>[^<]*<\/p>\n$/)
  })

  it('escapes signs that only mean something in Obsidian', () => {
    expect(htmlToMarkdown('<p>#tag a#b (#c) ==x== %%y%% $1 and $2</p>')).toBe(
      '\\#tag a#b (\\#c) \\=\\=x\\=\\= \\%\\%y\\%\\% \\$1 and \\$2',
    )
    expect(htmlToMarkdown('<p>5$</p>')).toBe('5$')
  })
})
