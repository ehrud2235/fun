import { z } from 'zod';

// zod 는 스키마를 만들 때 eval 을 시도해 본다. 보안 정책(CSP)에 걸리므로 다른 모듈보다 먼저 꺼 둔다.
z.config({ jitless: true });
