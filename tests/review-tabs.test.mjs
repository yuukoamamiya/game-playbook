import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import test from 'node:test';

import {filterReviewTabs} from '../plugins/remark-review-tabs.mjs';
import {parseWebpDimensions, readWebpDimensions} from '../scripts/lib/images.mjs';

test('filterReviewTabs drops untranslated placeholder tabs at compile time', () => {
  const translated = '这是一段足够长的完整中文译文内容，用来验证编译期插件能够准确保留真正已经完成翻译的媒体标签页。';
  const source = [
    '<ReviewTabs slug="sample">',
    `<ReviewTab site="ign" label="IGN">\n\n${translated}\n\n</ReviewTab>`,
    '<ReviewTab site="gamespot" label="GameSpot">\n\nGameSpot 中文译文待补。\n\n</ReviewTab>',
    '<ReviewTab site="eurogamer" label="Eurogamer">\n\n待补\n\n</ReviewTab>',
    '</ReviewTabs>',
  ].join('\n');

  const ignStart = source.indexOf('<ReviewTab site="ign"');
  const ignEnd = source.indexOf('</ReviewTab>', ignStart) + '</ReviewTab>'.length;
  const gsStart = source.indexOf('<ReviewTab site="gamespot"');
  const gsEnd = source.indexOf('</ReviewTab>', gsStart) + '</ReviewTab>'.length;
  const egStart = source.indexOf('<ReviewTab site="eurogamer"');
  const egEnd = source.indexOf('</ReviewTab>', egStart) + '</ReviewTab>'.length;

  const tree = {
    type: 'root',
    children: [{
      type: 'mdxJsxFlowElement',
      name: 'ReviewTabs',
      children: [
        {
          type: 'mdxJsxFlowElement',
          name: 'ReviewTab',
          attributes: [{type: 'mdxJsxAttribute', name: 'site', value: 'ign'}],
          position: {start: {offset: ignStart}, end: {offset: ignEnd}},
          children: [],
        },
        {
          type: 'mdxJsxFlowElement',
          name: 'ReviewTab',
          attributes: [{type: 'mdxJsxAttribute', name: 'site', value: 'gamespot'}],
          position: {start: {offset: gsStart}, end: {offset: gsEnd}},
          children: [],
        },
        {
          type: 'mdxJsxFlowElement',
          name: 'ReviewTab',
          attributes: [{type: 'mdxJsxAttribute', name: 'site', value: 'eurogamer'}],
          position: {start: {offset: egStart}, end: {offset: egEnd}},
          children: [],
        },
      ],
    }],
  };

  filterReviewTabs(tree, {value: source});

  const remaining = tree.children[0].children;
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].attributes[0].value, 'ign');
});

test('filterReviewTabs falls back to AST text when source offsets are absent', () => {
  const translated = '这是一段足够长的完整中文译文内容，用来验证编译期插件在没有源码偏移信息时也能正确保留已翻译的标签。';
  const tree = {
    type: 'root',
    children: [{
      type: 'mdxJsxFlowElement',
      name: 'ReviewTabs',
      children: [
        {
          type: 'mdxJsxFlowElement',
          name: 'ReviewTab',
          attributes: [{type: 'mdxJsxAttribute', name: 'site', value: 'ign'}],
          children: [{type: 'paragraph', children: [{type: 'text', value: translated}]}],
        },
        {
          type: 'mdxJsxFlowElement',
          name: 'ReviewTab',
          attributes: [{type: 'mdxJsxAttribute', name: 'site', value: 'gamespot'}],
          children: [{type: 'paragraph', children: [{type: 'text', value: '太短'}]}],
        },
      ],
    }],
  };

  filterReviewTabs(tree, {});

  assert.equal(tree.children[0].children.length, 1);
  assert.equal(tree.children[0].children[0].attributes[0].value, 'ign');
});

test('parseWebpDimensions handles VP8X, VP8, VP8L headers and real hero image', async () => {
  const makeHeader = (chunk) => {
    const buf = Buffer.alloc(32);
    buf.write('RIFF', 0, 'ascii');
    buf.write('WEBP', 8, 'ascii');
    buf.write(chunk, 12, 'ascii');
    return buf;
  };

  const vp8x = makeHeader('VP8X');
  // 1200 - 1 = 1199 (0x04af), 630 - 1 = 629 (0x0275)
  vp8x[24] = 0xaf; vp8x[25] = 0x04; vp8x[26] = 0x00;
  vp8x[27] = 0x75; vp8x[28] = 0x02; vp8x[29] = 0x00;
  assert.deepEqual(parseWebpDimensions(vp8x), {width: 1200, height: 630});

  const vp8 = makeHeader('VP8 ');
  vp8.writeUInt16LE(1280, 26);
  vp8.writeUInt16LE(720, 28);
  assert.deepEqual(parseWebpDimensions(vp8), {width: 1280, height: 720});

  const vp8l = makeHeader('VP8L');
  const bits = ((800 - 1) & 0x3fff) | (((600 - 1) & 0x3fff) << 14);
  vp8l.writeUInt32LE(bits, 21);
  assert.deepEqual(parseWebpDimensions(vp8l), {width: 800, height: 600});

  assert.equal(parseWebpDimensions(Buffer.from('not-a-webp')), null);

  const realDims = await readWebpDimensions(resolve('static/img/reviews-webp/hades.webp'));
  assert.ok(realDims && realDims.width > 0 && realDims.height > 0);
});
