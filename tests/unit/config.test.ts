import { describe, expect, it } from 'vitest';
import { SITE_CONFIG } from '../../src/config/site';
import { AI_MODELS } from '../../src/config/models';
import { normalizeKannadaGlossary } from '../../src/config/glossary';

describe('Phase 0 config smoke tests', () => {
  it('locks 5 campus wings and 4 RBAC roles', () => {
    expect(SITE_CONFIG.wings).toEqual(['shishu', 'primary', 'highschool', 'puc', 'navachetana']);
    expect(SITE_CONFIG.roles).toEqual(['owner', 'admin', 'editor', 'admissions']);
    expect(SITE_CONFIG.workflow.simple_workflow).toBe(false);
  });

  it('uses active Workers AI model IDs', () => {
    expect(AI_MODELS.chatPrimary).toBe('@cf/meta/llama-3.3-70b-instruct-fp8-fast');
    expect(AI_MODELS.translation).toBe('@cf/ai4bharat/indictrans2-en-indic-1B');
  });

  it('normalizes Kannada institution terms', () => {
    expect(normalizeKannadaGlossary('ಜ್ಞಾನವಾಹಿನಿ ಮತ್ತು ಸೇವಾವಾಹಿನಿ')).toBe('ಜ್ಞಾನವಾಹಿನೀ ಮತ್ತು ಸೇವಾವಾಹಿನೀ');
  });
});
