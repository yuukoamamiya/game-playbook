import test from 'node:test';
import assert from 'node:assert/strict';
import {injectGameVersions, toVersionNodes} from '../plugins/remark-game-versions.mjs';

test('version data becomes a searchable table with one row per release and platform', () => {
  const nodes = toVersionNodes([
    {
      sourceSlug: 'example', versionTitle: 'Example', platform: 'PC', score: 91,
      metacriticUrl: 'https://www.metacritic.com/game/example/',
    },
    {
      sourceSlug: 'example', versionTitle: 'Example', platform: 'PlayStation 5', score: 89,
      metacriticUrl: 'https://www.metacritic.com/game/example/',
    },
    {
      sourceSlug: 'example', versionTitle: 'Example', platform: 'PC', score: 91,
      metacriticUrl: 'https://www.metacritic.com/game/example/',
    },
  ]);

  assert.equal(nodes[0].type, 'heading');
  assert.equal(nodes[1].type, 'table');
  assert.equal(nodes[1].children.length, 3);
  assert.equal(nodes[1].children[1].children[0].children[0].value, 'Example');
  assert.equal(nodes[1].children[1].children[2].children[0].url, 'https://www.metacritic.com/game/example/');
});

test('single-version pages do not render an empty table', () => {
  assert.deepEqual(toVersionNodes([
    {sourceSlug: 'solo', versionTitle: 'Solo', platform: 'PC', score: null, metacriticUrl: ''},
  ]), []);
});

test('injectGameVersions automatically inserts version table before ReviewTabs when tag is absent', async () => {
  const tree = {
    type: 'root',
    children: [
      {type: 'heading', depth: 1, children: [{type: 'text', value: 'Hades'}]},
      {type: 'paragraph', children: [{type: 'image', url: '/img/reviews-webp/hades.webp', alt: 'Hades 游戏头图'}]},
      {type: 'mdxJsxFlowElement', name: 'ReviewTabs', attributes: [{type: 'mdxJsxAttribute', name: 'slug', value: 'hades'}], children: []},
    ],
  };

  const transform = injectGameVersions({
    loadVersions: async () => [
      {sourceSlug: 'hades', versionTitle: 'Hades', platform: 'PC', score: 93, metacriticUrl: 'https://mc.example/pc'},
      {sourceSlug: 'hades', versionTitle: 'Hades', platform: 'Nintendo Switch', score: 93, metacriticUrl: 'https://mc.example/ns'},
    ],
  });

  await transform(tree, {data: {frontMatter: {slug: 'hades'}}});

  assert.equal(tree.children[2].type, 'heading');
  assert.equal(tree.children[2].children[0].value, '版本信息');
  assert.equal(tree.children[3].type, 'table');
  assert.equal(tree.children[4].name, 'ReviewTabs');
});

test('injectGameVersions replaces explicit GameVersions without duplicating the table', async () => {
  const tree = {
    type: 'root',
    children: [
      {type: 'heading', depth: 1, children: [{type: 'text', value: 'Elden Ring'}]},
      {type: 'mdxJsxFlowElement', name: 'GameVersions', attributes: [{type: 'mdxJsxAttribute', name: 'slug', value: 'elden-ring'}], children: []},
      {type: 'mdxJsxFlowElement', name: 'ReviewTabs', attributes: [{type: 'mdxJsxAttribute', name: 'slug', value: 'elden-ring'}], children: []},
    ],
  };

  const transform = injectGameVersions({
    loadVersions: async () => [
      {sourceSlug: 'elden-ring', versionTitle: 'Elden Ring', platform: 'PC', score: 94, metacriticUrl: 'https://mc.example/er'},
      {sourceSlug: 'elden-ring-sote', versionTitle: 'Elden Ring: Shadow of the Erdtree', platform: 'PC', score: 94, metacriticUrl: 'https://mc.example/sote'},
    ],
  });

  await transform(tree, {data: {frontMatter: {slug: 'elden-ring'}}});

  const versionHeadings = tree.children.filter((node) => node.type === 'heading' && node.children?.[0]?.value === '版本信息');
  assert.equal(versionHeadings.length, 1);
  assert.equal(tree.children[1].type, 'heading');
  assert.equal(tree.children[2].type, 'table');
  assert.equal(tree.children[3].name, 'ReviewTabs');
});
