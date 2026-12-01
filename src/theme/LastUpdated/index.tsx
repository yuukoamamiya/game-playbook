import React from 'react';
import {useDateTimeFormat} from '@docusaurus/theme-common/internal';

type LastUpdatedProps = {
  lastUpdatedAt?: number;
  lastUpdatedBy?: string;
};

/**
 * Chinese version of the theme's LastUpdated footer. The date comes from git
 * (docs.showLastUpdateTime), so the visible date matches sitemap lastmod.
 */
export default function LastUpdated({lastUpdatedAt}: LastUpdatedProps): React.ReactElement | null {
  const dateTimeFormat = useDateTimeFormat({
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  if (!lastUpdatedAt) return null;
  const date = new Date(lastUpdatedAt);
  return (
    <span className="theme-last-updated">
      最后更新于{' '}
      <time dateTime={date.toISOString()} itemProp="dateModified">
        {dateTimeFormat.format(date)}
      </time>
    </span>
  );
}
