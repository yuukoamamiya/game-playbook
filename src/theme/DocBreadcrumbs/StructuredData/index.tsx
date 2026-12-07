import React from 'react';
import Head from '@docusaurus/Head';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {useBreadcrumbsStructuredData} from '@docusaurus/plugin-content-docs/client';
import type {Props} from '@theme/DocBreadcrumbs/StructuredData';
import {serializeJsonLd} from '../../../lib/jsonLd';
import {GAMES_INDEX_LABEL, GAMES_INDEX_PATH, isGameDocBreadcrumbs} from '../shared';

type ListItem = {
  '@type': 'ListItem';
  position: number;
  name: string;
  item: string;
};

/**
 * Adds the site root and the game directory to the docs breadcrumb graph.
 * Docusaurus only emits the current doc by default, which is a one-item
 * breadcrumb and gives search engines no hierarchy to work with.
 */
export default function DocBreadcrumbsStructuredData({breadcrumbs}: Props): React.ReactElement {
  const {siteConfig} = useDocusaurusContext();
  const base = `${siteConfig.url}${siteConfig.baseUrl}`.replace(/\/+$/, '');
  const gamesIndexPath = useBaseUrl(GAMES_INDEX_PATH);
  const structuredData = useBreadcrumbsStructuredData({breadcrumbs});
  const current = structuredData.itemListElement as ListItem[];

  const items: ListItem[] = [{
    '@type': 'ListItem',
    position: 1,
    name: '游戏橱窗',
    item: `${base}/`,
  }];

  if (isGameDocBreadcrumbs(breadcrumbs, gamesIndexPath)) {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: GAMES_INDEX_LABEL,
      item: `${siteConfig.url.replace(/\/+$/, '')}${gamesIndexPath}`,
    });
  }
  items.push(...current);

  return (
    <Head>
      <script type="application/ld+json">
        {serializeJsonLd({
          ...structuredData,
          itemListElement: items.map((item, index) => ({...item, position: index + 1})),
        })}
      </script>
    </Head>
  );
}
