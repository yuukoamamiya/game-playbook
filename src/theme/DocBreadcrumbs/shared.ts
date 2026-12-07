export const GAMES_INDEX_LABEL = '游戏文档库';
export const GAMES_INDEX_PATH = '/docs/games/';

export function isGameDocBreadcrumbs(
  breadcrumbs: ReadonlyArray<{href?: string}>,
  gamesIndexPath: string,
): boolean {
  return breadcrumbs.some((item) => (
    item.href?.startsWith(gamesIndexPath) && item.href !== gamesIndexPath
  ));
}
