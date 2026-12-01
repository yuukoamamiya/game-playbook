import React from 'react';
import MDXComponents from '@theme-original/MDXComponents';
import MDXImg from '@theme/MDXComponents/Img';
import ReviewImage from '@site/src/components/ReviewImage';
import ReviewTabs, {ReviewTab} from '@site/src/components/ReviewTabs';
import SeoMeta from '@site/src/components/SeoMeta';
import GameIndex from '@site/src/components/GameIndex';

// The page header image is the LCP element on every game page. The default MDX
// image component marks everything lazy; keep inline illustrations lazy but
// load the "游戏头图" immediately.
function HeroAwareImg(props: React.ComponentProps<'img'>): React.ReactElement {
  const isHero = typeof props.alt === 'string' && props.alt.includes('游戏头图');
  return (
    <MDXImg
      {...props}
      loading={isHero ? 'eager' : props.loading}
      fetchPriority={isHero ? 'high' : props.fetchPriority}
    />
  );
}

export default {
  ...MDXComponents,
  img: HeroAwareImg,
  ReviewImage,
  ReviewTabs,
  ReviewTab,
  SeoMeta,
  GameIndex,
};
