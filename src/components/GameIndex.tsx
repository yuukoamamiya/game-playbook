import React from 'react';
import Link from '@docusaurus/Link';
import catalogData from '@site/src/generated/catalog.json';
import styles from './GameIndex.module.css';

type CatalogEntry = {
  slug: string;
  title: string;
  titleEn: string;
  year: number | null;
  score: number | null;
  platforms: string[];
  description: string;
  intro: string;
};

const catalog = catalogData as CatalogEntry[];

const groups = new Map<number | 'unknown', CatalogEntry[]>();
for (const entry of catalog) {
  const key = entry.year ?? 'unknown';
  const list = groups.get(key) ?? [];
  list.push(entry);
  groups.set(key, list);
}

/**
 * Server-rendered directory for /docs/games/. It reads the generated catalog
 * instead of games.json so the page also gets the one-line description and the
 * optional editorial intro without loading the full per-platform catalog.
 */
export default function GameIndex(): React.ReactElement {
  return (
    <div className={styles.index}>
      <p className={styles.lead}>
        共收录 {catalog.length} 款游戏。每页包含平台、发售年份、Metacritic 评分，以及 IGN、GameSpot 等媒体的中文评测与专题译文。
      </p>
      {[...groups].map(([year, entries]) => (
        <section key={year} className={styles.year} aria-labelledby={`year-${year}`}>
          <h2 id={`year-${year}`} className={styles.yearTitle}>
            {year === 'unknown' ? '年份未知' : `${year} 年`}
          </h2>
          <ul className={styles.list}>
            {entries.map((entry) => (
              <li key={entry.slug} className={styles.item}>
                <Link to={`/docs/games/${entry.slug}/`} className={styles.title}>
                  {entry.title}
                </Link>
                <div className={styles.meta}>
                  {entry.year ?? '年份待补'} · {entry.platforms.join(' / ')} · Metacritic{' '}
                  {entry.score ?? '—'}
                </div>
                {entry.intro && <p className={styles.intro}>{entry.intro}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
