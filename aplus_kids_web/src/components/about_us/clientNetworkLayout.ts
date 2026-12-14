interface ClientLogo {
  relX: number;
  relY: number;
  normW: number;
  normH: number;
}

export function getClientLogoLayout(
  logos: ReadonlyArray<ClientLogo>,
  width: number,
  height: number,
  mobile: boolean,
) {
  if (!mobile) {
    const scale = Math.min(width / 1280, height / 616) * 0.94;
    return {
      radius: Math.max(205, Math.min(255, width * 0.29, height * 0.52)),
      tiles: logos.map((logo) => ({
        x: logo.relX * scale,
        y: logo.relY * scale,
        width: logo.normW * scale,
        height: logo.normH * scale,
      })),
    };
  }

  const columns = width < 340 ? 5 : width < 600 ? 6 : 8;
  const rows = Math.max(1, Math.ceil(logos.length / columns));
  const cellWidth = Math.max(1, width - 2 * Math.min(24, width * 0.06)) / columns;
  const cellHeight = Math.max(1, height - 64) / rows;
  let index = 0;
  const tiles = [];

  for (let row = 0; row < rows; row++) {
    const count = Math.ceil((logos.length - index) / (rows - row));
    for (let column = 0; column < count; column++, index++) {
      const logo = logos[index];
      const scale = Math.min(cellWidth * 0.8 / logo.normW, cellHeight * 0.76 / logo.normH);
      tiles.push({
        x: (column - (count - 1) / 2) * cellWidth + Math.sin(index * 2.39996) * cellWidth * 0.05,
        y: (row - (rows - 1) / 2) * cellHeight + Math.cos(index * 2.39996) * cellHeight * 0.05,
        width: logo.normW * scale,
        height: logo.normH * scale,
      });
    }
  }

  return {
    radius: Math.max(72, Math.min(140, width * 0.3, height * 0.26)),
    tiles,
  };
}
