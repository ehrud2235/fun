declare const __ARTIFACT__: boolean;

/**
 * claude.ai 페이지로 올린 빌드는 틀 안에서 돌아서 할 수 없는 일이 있다.
 * 파일 내려받기와 공유 창이 막혀 있고, 주소에 카드를 실어 보낼 수 없다.
 */
export const platform = {
  canDownload: !__ARTIFACT__,
  canLink: !__ARTIFACT__,
  canSend: !__ARTIFACT__,
};
