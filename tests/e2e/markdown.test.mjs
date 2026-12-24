import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const core = (name) => fileURLToPath(new URL(`../../extension/core/${name}.js`, import.meta.url));
let browser;
let page;

before(async () => {
  browser = await chromium.launch({ channel: 'chromium' });
  page = await browser.newPage();
});
after(() => browser.close());

const convert = async (html) => {
  await page.setContent(html);
  await page.addScriptTag({ path: core('base') });
  await page.addScriptTag({ path: core('markdown') });
  return page.evaluate(() => globalThis.MusePro.markdown.blocks(document.body).join('\n\n'));
};

const CASES = {
  'text and marks': ['<p>One <b>two</b> <i>three </i>four<br>five</p>', 'One **two** *three* four\nfive'],
  'characters that mean something in Markdown': ['<p>a*b_c [d] &lt;e&gt; `f`</p>', 'a\\*b\\_c \\[d\\] \\<e\\> \\`f\\`'],
  'links, only to safe addresses': ['<p><a href="https://a.com/x (1)">a</a> <a href="javascript:x()">b</a></p>', '[a](https://a.com/x%20%281%29) b'],
  headings: ['<h1>A</h1><h3>B</h3><h6>C</h6>', '### A\n\n##### B\n\n###### C'],
  'numbered lists, with their first number': ['<ol start="3"><li>a</li><li><p>b</p><p>c</p></li></ol>', '3. a\n4. b\n   c'],
  'nested lists': ['<ul><li>a<ol><li>b</li></ol></li></ul>', '- a\n  1. b'],
  'code with backticks inside': ['<pre>a\n```\nb</pre><p><code>x`y</code></p>', '````\na\n```\nb\n````\n\n`` x`y ``'],
  quotes: ['<blockquote><p>a</p><p>b</p></blockquote>', '> a\n>\n> b'],
  tables: ['<table><tr><th>a|b</th><th>c</th></tr><tr><td>1</td></tr></table>', '| a\\|b | c |\n| --- | --- |\n| 1 |  |'],
  'nothing that is not content': ['<div>a<button>Copy</button><span hidden>x</span><span aria-hidden="true">y</span><script>z</script><i data-mp>w</i></div>', 'a'],
  'line breaks of what a person typed': ['<div style="white-space: pre-wrap">a  b\nc\n\nd</div><div>e\nf</div>', 'a b\nc\n\nd\n\ne f'],
  'blocks inside inline elements': ['<span><p>a</p><p>b</p></span>', 'a\n\nb'],
};

for (const [name, [html, expected]] of Object.entries(CASES)) {
  test(name, async () => assert.equal(await convert(html), expected));
}

test('file names that any system accepts', async () => {
  await convert('<p></p>');
  const name = (title) => page.evaluate((value) => globalThis.MusePro.markdown.fileName(value, '2026-12-24'), title);
  assert.equal(await name('a/b: "c"?'), 'a b c 2026-12-24.md');
  assert.equal(await name('...'), 'muse-chat 2026-12-24.md');
  assert.ok((await name('x'.repeat(300))).length < 100);
});
