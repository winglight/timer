// Local peaks measured in the 2400 × 1526 starlight photograph, in source pixels.
const STAR_POSITIONS = [
  [55.5, 171.5], [294.5, 203.5], [438.5, 94.5], [515.5, 79.5], [670.5, 189.5], [890.5, 126.5], [930.5, 141.5], [1077.5, 190.5],
  [1285.5, 176.5], [1360.5, 150.5], [1525.5, 142.5], [1670.5, 184.5], [1901.5, 91.5], [1960.5, 152.5], [2121.5, 185.5], [2359.5, 161.5],
  [173.5, 266.5], [308.5, 221.5], [465.5, 263.5], [540.5, 342.5], [743.5, 317.5], [802.5, 318.5], [1011.5, 215.5], [1176.5, 288.5],
  [1341.5, 264.5], [1459.5, 298.5], [1498.5, 294.5], [1759.5, 331.5], [1909.5, 325.5], [2004.5, 341.5], [2151.5, 294.5], [162.5, 376.5],
  [292.5, 410.5], [391.5, 472.5], [485.5, 429.5], [698.5, 488.5], [809.5, 422.5], [1049.5, 401.5], [1148.5, 454.5], [1201.5, 389.5],
  [1436.5, 451.5], [1515.5, 375.5], [1657.5, 363.5], [1868.5, 444.5], [1986.5, 427.5], [2097.5, 391.5], [2299.5, 461.5], [111.5, 544.5],
  [299.5, 570.5], [434.5, 550.5], [545.5, 546.5], [716.5, 543.5], [868.5, 544.5], [997.5, 521.5], [1130.5, 576.5], [1207.5, 518.5],
  [1393.5, 582.5], [1507.5, 625.5], [1646.5, 625.5], [1783.5, 528.5], [2020.5, 575.5], [2197.5, 581.5], [169.5, 727.5], [304.5, 661.5],
  [380.5, 725.5], [498.5, 642.5], [757.5, 649.5], [829.5, 637.5], [999.5, 735.5], [1174.5, 700.5], [1289.5, 669.5], [1463.5, 658.5],
  [1511.5, 681.5], [1776.5, 750.5], [1860.5, 733.5], [1992.5, 678.5], [2152.5, 679.5], [2271.5, 729.5], [165.5, 830.5], [187.5, 795.5],
  [343.5, 808.5], [576.5, 870.5], [758.5, 867.5], [896.5, 863.5], [983.5, 893.5], [1114.5, 834.5], [1292.5, 880.5], [1422.5, 839.5],
  [1496.5, 849.5], [1733.5, 809.5], [1820.5, 899.5], [2043.5, 780.5], [2180.5, 780.5],
];

function fade(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function createStarlightMotion(uniforms, random = Math.random) {
  let visibleStars = STAR_POSITIONS;
  let flashStart = 2 + random() * 2;
  let flashDuration = 0;
  let selected = [];
  let auroraStart = 5.5 + random() * 2;
  let auroraDuration = 16 + random() * 13;
  let auroraSeed = random() * 24;
  let auroraCenter = 0.35 + random() * 0.30;
  let auroraStrength = 0.65 + random() * 0.35;
  return {
    resize() {
      const { x: width, y: height } = uniforms.uPhotoSize.value;
      const { x: w, y: h, z: left, w: top } = uniforms.uCover.value;
      visibleStars = STAR_POSITIONS.filter(([x, y]) =>
        x / 2400 > left + .014 && x / 2400 < left + w - .014 &&
        y / 1526 > top + .014 && y / 1526 < top + h - .014
      ).map(([x, y]) => [x * width / 2400, y * height / 1526]);
    },
    update(time) {
      if (flashDuration && time >= flashStart + flashDuration) {
        flashStart = time + 3.6 + random() * 8.5;
        flashDuration = 0;
        selected = [];
      }
      if (time >= flashStart && !flashDuration) {
        flashStart = time;
        flashDuration = 0.34 + random() * 0.22;
        const count = visibleStars.length;
        const index = Math.floor(random() * count);
        if (count) selected = [visibleStars[index]];
        if (count > 1 && random() < 0.32) {
          const other = (index + 1 + Math.floor(random() * (count - 1))) % count;
          selected.push(visibleStars[other]);
        }
      }
      const pulse = flashDuration ? Math.sin(Math.PI * (time - flashStart) / flashDuration) ** 2 : 0;
      uniforms.uFlashes.value.forEach((flash, index) => {
        const star = selected[index];
        if (star) flash.set(...star, pulse * 1.25);
        else flash.set(0, 0, 0);
      });

      if (time >= auroraStart + auroraDuration) {
        auroraStart = time + 24 + random() * 52;
        auroraDuration = 16 + random() * 13;
        auroraSeed = random() * 24;
        auroraCenter = 0.35 + random() * 0.30;
        auroraStrength = 0.65 + random() * 0.35;
      }
      const age = time - auroraStart;
      const strength = auroraStrength * fade(age / 4.2) * fade((auroraDuration - age) / 6);
      uniforms.uAurora.value.set(strength, auroraCenter, auroraSeed, Math.max(0, age));
    }
  };
}
