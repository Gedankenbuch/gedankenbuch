import { describe, expect, it } from 'vitest'
import { htmlToMarkdown } from '../htmlToMarkdown'
import { markdownToHtml } from '../markdownToHtml'

describe('markdownToHtml', () => {
  it.each([
    '<h2>Day one</h2><p><strong>Bold</strong>, <em>it</em>alic, <s>gone</s>, <u>under</u>, <code>a_b</code><br>next line</p>',
    '<ul><li><p>one</p></li><li><p>two</p><ul><li><p>inner</p></li></ul></li></ul><p>after</p>',
    '<ol start="3"><li><p>three</p></li><li><p>four</p></li></ol><blockquote><p>said</p><p>more</p></blockquote><hr>',
    '<pre><code>x *y*\n\n\nz\n</code></pre><p>end</p>',
    '<p>a</p><p></p><p></p><p>b</p><h2>c</h2><p></p><p>d</p><ul><li><p>e</p></li></ul><p></p><p>f</p>',
    '<p><a href="https://a.example/x_y">https://a.example/x_y</a> <a href="https://b.example">b</a></p>',
    '<p># no 1. *a* _b_ [[c]] #tag ==d== ~~e~~ $1 $2 &lt;b&gt; &amp;amp; %%f%% \\ ![x](y)</p>',
    '<p>- no list</p><p>1. no list</p><p>1) no list</p><p>&gt; no quote</p><p>---</p>',
  ])('reads back what the export writes: %s', (html) => {
    expect(markdownToHtml(htmlToMarkdown(html), { emptyLines: true })).toEqual({
      html,
      embeds: [],
      tags: [],
    })
  })

  it('reads what Obsidian adds', () => {
    const { html, embeds, tags } = markdownToHtml(
      'Met [[Anna Berg|Anna]] in [[Places/Rome#Center]] #trip/rome (#food) a#b #1984 `#code`\nnext ==line==\n\n' +
        '![[sea view.jpg|300]] ![At home](../files/a%20b.png) ![[Other note]]\n\n- [x] done\n- [ ] open',
    )
    expect(html).toBe(
      '<p>Met Anna in Rome #trip/rome (#food) a#b #1984 <code>#code</code><br>next line</p>' +
        '<p>Other note</p><ul><li><p>☑ done</p></li><li><p>☐ open</p></li></ul>',
    )
    expect(embeds).toEqual([
      { target: 'sea view.jpg', title: '' },
      { target: '../files/a b.png', title: 'At home' },
    ])
    expect(tags).toEqual(['trip/rome', 'food'])
  })

  it('turns tables and pictures on the web into text the editor keeps', () => {
    const { html, embeds } = markdownToHtml(
      '| a | b |\n|---|---|\n| 1 | **2** |\n\n![cat](https://x.example/cat.jpg)',
    )
    expect(html).toBe(
      '<p>a | b</p><p>1 | <strong>2</strong></p><p><a href="https://x.example/cat.jpg">cat</a></p>',
    )
    expect(embeds).toEqual([])
  })

  it('lets nothing active in', () => {
    const { html } = markdownToHtml(
      '<img src=x onerror=alert(1)><script>alert(1)</script> [a](javascript:alert(1)) <b onclick="x()">b</b>',
    )
    expect(html).not.toMatch(/script|onerror|onclick|img/)
  })
})
