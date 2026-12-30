import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * 빌드 대상은 두 가지다.
 * - 기본: Fastify 서버의 /api 를 호출하는 웹 앱 (dist/)
 * - artifact: 서버 없이 페이지 안에서 대결 엔진이 도는 claude.ai 체험 페이지 (dist-artifact/)
 */
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    plugins: [react()],
    base: './',
    define: { __ARTIFACT__: JSON.stringify(artifact) },
    build: {
      outDir: artifact ? 'dist-artifact' : 'dist',
      emptyOutDir: true,
      // 체험 페이지는 다시 올릴 때 같은 파일을 바꿔 끼우도록 이름을 고정하고 한 덩어리로 묶는다
      ...(artifact ? { rolldownOptions: { output: { entryFileNames: 'app.js', assetFileNames: 'app[extname]', codeSplitting: false } } } : {}),
    },
    server: {
      port: 5173,
      proxy: { '/api': `http://127.0.0.1:${process.env.PORT ?? 8787}` },
    },
    preview: {
      // 체험 페이지가 올라갈 곳처럼 바깥으로 나가는 요청을 막고 본다
      headers: {
        'content-security-policy':
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data: blob:; connect-src 'self'",
      },
    },
  };
});
