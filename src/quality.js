// C3: adaptif kalite. Kare süresini ölçer; yavaşsa çözünürlük / yansıma / flare / MSAA düşürür, rahatlayınca geri çıkar.
// Seviye 0 = en yüksek kalite. Ardışık seviyeler maliyeti düşürür.

export function buildLevels(dpr) {
  const lv = [
    { pr: Math.min(dpr, 2), refl: 0.5, flare: true, samples: 4 },
    { pr: Math.min(dpr, 1.5), refl: 0.4, flare: true, samples: 4 },
    { pr: Math.min(dpr, 1.25), refl: 0.33, flare: true, samples: 2 },
    { pr: 1, refl: 0.25, flare: false, samples: 0 },
    { pr: 0.8, refl: 0, flare: false, samples: 0 },
    { pr: 0.62, refl: 0, flare: false, samples: 0 },
  ];
  // art arda aynı olanları ele
  return lv.filter((l, i) => i === 0 || JSON.stringify(l) !== JSON.stringify(lv[i - 1]));
}

export function createQuality({ levels, start = 0, apply, adaptive = true }) {
  let level = Math.min(start, levels.length - 1);
  let avg = 16.7;
  let tLow = 0, tHigh = 0, cooldown = 3, sinceUp = Infinity, failedUp = 0;
  apply(levels[level], level);

  function set(l) {
    level = Math.max(0, Math.min(levels.length - 1, l));
    apply(levels[level], level);
    avg = 16.7; tLow = tHigh = 0; cooldown = 3;
  }

  return {
    get level() { return level; },
    get count() { return levels.length; },
    set,
    /** dtRaw: kırpılmamış kare süresi (sn) */
    tick(dtRaw) {
      if (!adaptive || dtRaw > 0.3 || dtRaw <= 0) return; // sekme geçişi vb. atlanır
      sinceUp += dtRaw;
      cooldown -= dtRaw;
      avg += (dtRaw * 1000 - avg) * 0.06;
      if (cooldown > 0) return;
      if (avg > 25) { tLow += dtRaw; tHigh = 0; } else if (avg < 18) { tHigh += dtRaw; tLow = 0; } else { tLow = tHigh = 0; }
      if (tLow > 1.5 && level < levels.length - 1) {
        if (sinceUp < 12) failedUp++; // yeni yükseltme tutmadı
        set(level + 1);
      } else if (tHigh > 9 && level > 0 && failedUp < 2) {
        sinceUp = 0;
        set(level - 1);
      }
    },
  };
}
