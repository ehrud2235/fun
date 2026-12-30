import { useEffect, useState } from 'react';

declare const __ARTIFACT__: boolean;
declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

/** claude.ai 가 페이지에 열어 주는 기능. 이 화면에서 쓸 수 없으면 null */
export async function pageFeature<T>(name: string): Promise<T | null> {
  try {
    return ((await window.claude?.use(name)) as T | undefined) ?? null;
  } catch {
    return null;
  }
}

export type SaveFile = (filename: string, data: Blob) => Promise<void>;

const saveByLink: SaveFile = async (filename, data) => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(data);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
};

/** 체험 페이지는 틀 안에서 돌아서 직접 내려받을 수 없고, claude.ai 에 저장을 부탁해야 한다 */
async function saveByPage(): Promise<SaveFile | null> {
  const downloads = await pageFeature<{ save(file: { filename: string; data: Blob }): Promise<unknown> }>('downloads');
  return downloads && (async (filename, data) => void (await downloads.save({ filename, data })));
}

/** 웹 앱과 claude.ai 체험 페이지가 서로 다른 점 */
export const platform = {
  /** 주소에 카드를 실어 보낼 수 있는지 */
  canLink: !__ARTIFACT__,
  /** 기기의 공유 창을 열 수 있는지 */
  canSend: !__ARTIFACT__,
  saveFile: __ARTIFACT__ ? saveByPage() : Promise.resolve(saveByLink),
  /** MOCK 으로 열렸을 때 실제 AI 를 쓰는 방법 */
  mockHint: __ARTIFACT__ ? 'claude.ai에 로그인해서 열면 실제 Claude가 답합니다.' : '',
};

/** 파일로 저장하는 방법. 아직 모르거나 막혀 있으면 null */
export function useSaveFile(): SaveFile | null {
  const [save, setSave] = useState<SaveFile | null>(null);
  useEffect(() => {
    void platform.saveFile.then((found) => setSave(() => found));
  }, []);
  return save;
}
