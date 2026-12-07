import React, {useMemo} from 'react';
import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

type ReviewTabProps = {id?: string; site: string; label: string; children: React.ReactNode};

export function ReviewTab({children}: ReviewTabProps): React.ReactElement {
  return <>{children}</>;
}

function tabKey(props: {id?: string; site: string}): string {
  return props.id ?? props.site;
}

/**
 * Renders the translated review tabs kept by plugins/remark-review-tabs.mjs at
 * MDX compile time, so zero runtime data fetch or per-slug bundle is needed.
 */
export default function ReviewTabs({
  slug,
  children,
}: {
  slug: string;
  children: React.ReactNode;
}): React.ReactElement | null {
  const items = useMemo(
    () => React.Children.toArray(children).filter(
      (child): child is React.ReactElement<ReviewTabProps> => React.isValidElement<ReviewTabProps>(child),
    ),
    [children],
  );

  if (items.length === 0) return null;
  if (items.length === 1) {
    const item = items[0];
    return (
      <>
        <h2 className="visually-hidden">{item.props.label}</h2>
        {item.props.children}
      </>
    );
  }

  return (
    // groupId 按 slug 区分：Docusaurus 会把选中的 tab 记进 localStorage，
    // 共用一个 id 时切到别的页面会沿用上一页的选择，落到不存在的媒体上。
    <Tabs groupId={`review-source-${slug}`}>
      {items.map((child) => (
        <TabItem key={tabKey(child.props)} value={tabKey(child.props)} label={child.props.label}>
          {child.props.children}
        </TabItem>
      ))}
    </Tabs>
  );
}
