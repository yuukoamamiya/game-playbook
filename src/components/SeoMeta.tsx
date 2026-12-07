import React from 'react';
import Head from '@docusaurus/Head';
import {escapeJsonLd} from '../lib/jsonLd';

type SeoMetaProps = {
  title: string;
  siteTitle: string;
  description: string;
  image?: string;
  imageWidth?: number | string;
  imageHeight?: number | string;
  /** JSON-LD encoded with encodeURIComponent so it survives MDX attribute escaping. */
  jsonLd?: string;
};

function decodeJsonLd(value?: string): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/**
 * Per-page metadata injected by plugins/remark-seo-meta.mjs. Docusaurus still
 * owns canonical/hreflang; this only fills the tags that the docs plugin cannot
 * derive from data/metacritic-games.json.
 */
export default function SeoMeta({
  title,
  siteTitle,
  description,
  image,
  imageWidth,
  imageHeight,
  jsonLd,
}: SeoMetaProps): React.ReactElement {
  const schema = decodeJsonLd(jsonLd);
  return (
    <Head>
      <title>{`${title} | ${siteTitle}`}</title>
      <meta name="description" content={description} />
      <meta property="og:type" content="article" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      {image && <meta property="og:image" content={image} />}
      {image && <meta property="og:image:alt" content={title} />}
      {image && imageWidth && imageHeight && (
        <meta property="og:image:width" content={String(imageWidth)} />
      )}
      {image && imageWidth && imageHeight && (
        <meta property="og:image:height" content={String(imageHeight)} />
      )}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      {image && <meta name="twitter:image" content={image} />}
      {image && <meta name="twitter:image:alt" content={title} />}
      {schema && <script type="application/ld+json">{escapeJsonLd(schema)}</script>}
    </Head>
  );
}
