import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { arrowsStorage, resumeLevelFrom } from './storage';
import { ArrowsEngine } from './engine';

function installMemoryStorage() {
  const store = new Map<string, string>();
  const memory = {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
  const matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: memory, matchMedia },
  });
  return store;
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'window');
});

describe('arrows progress resume', () => {
  it('resumes the last stored level when lastLevel is missing', () => {
    assert.equal(resumeLevelFrom({ maxUnlocked: 6, lastLevel: 0, levels: {} }), 6);
    assert.equal(resumeLevelFrom({ maxUnlocked: 6, lastLevel: 4, levels: {} }), 4);
    assert.equal(resumeLevelFrom({ maxUnlocked: 3, lastLevel: 9, levels: {} }), 3);
  });

  it('stores the last stage and continues from it after a new session', () => {
    installMemoryStorage();
    arrowsStorage.markLevelComplete(4, 6, 2);
    arrowsStorage.rememberLevel(5);
    const progress = arrowsStorage.loadProgress();
    assert.equal(progress.maxUnlocked, 5);
    assert.equal(progress.lastLevel, 5);

    const engine = new ArrowsEngine();
    assert.equal(engine.getSnapshot().level, 5);
    assert.equal(engine.getSnapshot().status, 'ready');
  });

  it('advances the continue point after a level is cleared', () => {
    installMemoryStorage();
    const engine = new ArrowsEngine();
    engine.startLevel(1);
    const id = engine.getSnapshot().arrows[0].id;
    engine.tapArrow(id);
    const feedback = engine.getSnapshot().feedback;
    assert.equal(feedback?.kind, 'escape');
    if (feedback?.kind !== 'escape') return;
    engine.completeEscape(id, feedback.serial);
    assert.equal(arrowsStorage.loadProgress().lastLevel, 2);

    const again = new ArrowsEngine();
    assert.equal(again.getSnapshot().level, 2);
  });
});
