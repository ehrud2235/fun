import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * 빌드 대상은 두 가지다.
 * - 기본: Fastify 서버의 /api 를 호출하는 웹 앱 (dist/)
 * - artifact: 서버 없이 페이지 안에서 대결 엔진이 도는 체험판 (dist-artifact/)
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
    },
    server: {
      port: 5173,
      proxy: { '/api': `http://127.0.0.1:${process.env.PORT ?? 8787}` },
    },
  };
});
