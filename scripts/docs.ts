import { existsSync } from 'node:fs'
import { basename, dirname, relative, resolve } from 'node:path'
import { Marked, TextRenderer, type Tokens } from 'marked'
import type { Plugin } from 'vite'

/** As GitHub does it, so that links to a section work there too. */
export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s/g, '-')
}

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * Turns a page of the documentation into a module with its title, its first
 * paragraph, its sections and its HTML. The page is a Markdown file that starts
 * with a "# " heading and links to others by file name ("sync.md#your-devices"),
 * so it can be read on GitHub too. An image has its size as its title
 * ("1300x668"); if there is a "-m-" version next to it, small screens show that.
 */
export function renderDoc(source: string, file: string): string {
  const imports: string[] = []
  const sections: { id: string; title: string }[] = []
  // The folder of a page is its language, see docPath in src/data/docs.ts
  const base = basename(dirname(file)) === 'de' ? '/docs/de' : '/docs'
  let title = ''
  let intro = ''

  // The introduction is shown without formatting in the list of pages
  const plain = new TextRenderer()

  const importAsset = (path: string) => {
    imports.push(path)
    return `%%ASSET${imports.length - 1}%%`
  }

  const marked = new Marked({
    renderer: {
      heading({ depth, text, tokens }: Tokens.Heading) {
        // The page shows its title itself
        if (depth === 1) {
          title = text
          return ''
        }
        const id = headingId(text)
        if (depth === 2) sections.push({ id, title: text })
        return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>\n`
      },
      paragraph({ tokens }: Tokens.Paragraph) {
        intro ||= this.parser.parseInline(tokens, plain)
        // An image is a block of its own
        const only = tokens.length === 1 && tokens[0].type === 'image'
        const html = this.parser.parseInline(tokens)
        return only ? html : `<p>${html}</p>\n`
      },
      link({ href, tokens }: Tokens.Link) {
        const text = this.parser.parseInline(tokens)
        if (/^https?:/.test(href)) {
          return `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`
        }
        const url = href.replace(/^([\w-]+)\.md/, `${base}/$1`)
        return `<a href="${escape(url)}">${text}</a>`
      },
      image({ href, title: size, text }: Tokens.Image) {
        const [width, height] = size?.split('x') ?? []
        const small = href.replace(/-(\w+\.webp)$/, '-m-$1')
        const img = `<img src="${importAsset(href)}" alt="${escape(text)}" width="${width}" height="${height}">`
        if (small === href || !existsSync(resolve(dirname(file), small))) return img
        return `<picture><source media="(max-width: 640px)" srcset="${importAsset(small)}">${img}</picture>\n`
      },
      table(token: Tokens.Table) {
        const cells = (row: Tokens.TableCell[], tag: string) =>
          row.map((c) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`).join('')
        const body = token.rows.map((row) => `<tr>${cells(row, 'td')}</tr>`).join('')
        // Scrolls by itself on a phone, with the keyboard too
        return `<div class="table" tabindex="0"><table><thead><tr>${cells(token.header, 'th')}</tr></thead><tbody>${body}</tbody></table></div>\n`
      },
    },
  })

  const html = marked.parse(source, { async: false })
  if (!title) throw new Error(`${relative(process.cwd(), file)} needs a "# " heading`)
  const withAssets = JSON.stringify(html).replace(/%%ASSET(\d+)%%/g, '" + asset$1 + "')
  return [
    ...imports.map((path, i) => `import asset${i} from ${JSON.stringify(path)}`),
    `export default ${JSON.stringify({ title, intro, sections }).slice(0, -1)}, html: ${withAssets} }`,
  ].join('\n')
}

export function docsPages(): Plugin {
  return {
    name: 'docs-pages',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0]
      if (/\/docs\/\w+\/[\w-]+\.md$/.test(file)) return { code: renderDoc(code, file), map: null }
    },
  }
}
