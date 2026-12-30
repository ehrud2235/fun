import { PersonaFingerprintEngine } from '../core/PersonaFingerprintEngine';
import { personaLines } from '../core/PersonaService';
import type { Persona } from '../core/types';

/** 프로필을 만들기까지 남은 대화 수 */
export function exchangesLeft(persona: Persona): number {
  return Math.ceil((1 - PersonaFingerprintEngine.readiness(personaLines(persona))) * 4);
}

/** 프로필을 만든 뒤에 새로 쌓인 대화 수 */
export function sinceProfile(persona: Persona): number {
  const at = persona.profile?.provenance.at;
  return at ? persona.messages.filter((m) => m.role === 'user' && m.at > at).length : 0;
}

export function readinessText(persona: Persona): string {
  const left = exchangesLeft(persona);
  if (persona.profile) return `대화 ${persona.messages.filter((m) => m.role === 'user').length}번, 특징 ${persona.profile.traits.length}개`;
  return left ? `${left}번만 더 이야기하면 버릇을 정리할 수 있습니다.` : '버릇을 정리할 만큼 이야기했습니다.';
}
