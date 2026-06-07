const SKY_FORCE_SETTINGS_KEY = 'sky-force-reloaded-settings-v1';

const SkyForceSettings = {
  _default() {
    return {
      sfxVolume: 80,
      musicVolume: 70,
      screenShake: true,
      mute: false,
    };
  },

  load() {
    try {
      const raw = localStorage.getItem(SKY_FORCE_SETTINGS_KEY);
      if (!raw) return this._default();
      return { ...this._default(), ...JSON.parse(raw) };
    } catch {
      return this._default();
    }
  },

  write(data) {
    localStorage.setItem(SKY_FORCE_SETTINGS_KEY, JSON.stringify(data));
  },

  screenShakeEnabled() {
    return this.load().screenShake !== false;
  },
};
