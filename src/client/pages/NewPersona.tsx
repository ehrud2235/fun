import { useState } from 'react';
import { screenInput } from '../../core/safety';
import { LIMITS } from '../../core/types';
import { Button, Paper } from '../components/parts';
import { useDraft } from '../draft';
import { go } from '../router';
import { store } from '../store';

export function NewPersona() {
  const [name, setName] = useDraft('new-name');
  const [intro, setIntro] = useDraft('new-intro');
  const [problem, setProblem] = useState('');
  return (
    <Paper no="1" title="선수등록신청서" className="apply">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const reason = !name.trim() ? '이름을 적어 주세요.' : (screenInput(name) ?? (intro.trim() ? screenInput(intro) : null));
          if (reason) return setProblem(reason);
          setName('');
          setIntro('');
          go('train', store.create({ name, intro }).id);
        }}
      >
        <label className="field">
          AI 이름
          <input value={name} maxLength={LIMITS.name} onChange={(e) => setName(e.target.value)} aria-describedby="name-problem" autoComplete="off" autoFocus />
          <small>부르고 싶은 대로 짓습니다. 실제 사람 이름은 쓰지 마세요.</small>
        </label>
        <label className="field">
          한 줄 소개 (비워도 됩니다)
          <input value={intro} maxLength={LIMITS.intro} onChange={(e) => setIntro(e.target.value)} placeholder="예: 답장 문구를 같이 고민하는 친구" autoComplete="off" />
        </label>
        <p>
          성격 칸은 없습니다. 어떤 말을 하고, 무엇을 좋아하고, 뭐라고 시키는지에 따라 버릇이 생깁니다. 그 버릇이 나중에 이 AI가 들고 나올 물건이 됩니다.
        </p>
        <p id="name-problem" role="alert">
          {problem}
        </p>
        <Button type="submit" className="big">
          등록하고 훈련실로
        </Button>
      </form>
    </Paper>
  );
}
