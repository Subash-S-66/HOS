export type Member = { name: string; color: string };
export type HiveMap = {
  title: string;
  slots: (Member | null)[];
  legend: { color: string; description: string }[];
};
export type PublishedMap = HiveMap & { _id: string; hidden?: boolean };

export function activeLegend(map: HiveMap) {
  const colors = new Set(
    map.slots.flatMap((member) => (member ? [member.color] : [])),
  );
  return Array.from(colors, (color) => ({
    color,
    description:
      map.legend.find((role) => role.color === color)?.description ?? "",
  }));
}

export function ink(color: string) {
  const rgb = [1, 3, 5].map(
    (offset) => parseInt(color.slice(offset, offset + 2), 16) / 255,
  );
  const luminance = rgb.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * luminance[0] + 0.7152 * luminance[1] + 0.0722 * luminance[2] >
    0.179
    ? "#000"
    : "#fff";
}

export const maxHiveSpots = 36;

export function hiveLayout(count: number) {
  const columns = count > 25 ? 6 : Math.min(5, count);
  const rows =
    count === 20 ? 5 : Math.max(count > 25 ? 6 : 1, Math.ceil(count / columns));
  const cells = Array.from(
    { length: count === 20 ? 25 : count },
    (_, index) => ({
      column: index % columns,
      row: Math.floor(index / columns),
    }),
  );
  if (count === 20) {
    const radiusSquared = ({ column, row }: (typeof cells)[number]) =>
      (column - 2) ** 2 + (row - 2) ** 2;
    // Stable ties leave the bottom-center edge spot open.
    cells.sort((a, b) => radiusSquared(a) - radiusSquared(b));
  }
  return { columns, rows, cells: cells.slice(0, count) };
}

export function downloadMap(map: HiveMap) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { columns, rows, cells } = hiveLayout(map.slots.length);
  const tile = 180;
  const gap = 8;
  const inset = 24;
  const width = Math.max(620, columns * (tile + gap) - gap + inset * 2);

  function wrap(text: string, limit: number) {
    const lines: string[] = [];
    let line = "";
    for (const char of text) {
      if (ctx!.measureText(line + char).width > limit) {
        const split = line.lastIndexOf(" ");
        lines.push(split > 0 ? line.slice(0, split) : line);
        line = split > 0 ? line.slice(split + 1) + char : char;
      } else line += char;
    }
    return [...lines, line];
  }

  ctx.font = "bold 40px sans-serif";
  const title = wrap(map.title, width - inset * 2);
  const gridTop = inset + title.length * 49 + 12;
  const gridBottom = gridTop + rows * (tile + gap);
  ctx.font = "22px sans-serif";
  const legend = activeLegend(map).map((role) => ({
    ...role,
    lines: wrap(role.description || role.color, width - inset * 2 - 42),
  }));
  canvas.width = width;
  canvas.height =
    gridBottom +
    inset +
    (legend.length
      ? 50 +
        legend.reduce((height, role) => height + role.lines.length * 28 + 10, 0)
      : 0);
  ctx.fillStyle = "#f6f2e9";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = "top";
  ctx.font = "bold 40px sans-serif";
  ctx.fillStyle = "#161616";
  title.forEach((line, index) => ctx.fillText(line, inset, inset + index * 49));
  map.slots.forEach((member, index) => {
    const { column, row } = cells[index];
    const x = inset + column * (tile + gap);
    const y = gridTop + row * (tile + gap);
    const color = member?.color ?? "#ffffff";
    ctx.fillStyle = color;
    ctx.fillRect(x, y, tile, tile);
    ctx.strokeStyle = "#827e76";
    ctx.strokeRect(x, y, tile, tile);
    if (member) {
      ctx.font = "bold 22px sans-serif";
      ctx.fillStyle = ink(color);
      const lines = wrap(member.name, tile - 18);
      lines.forEach((line, lineIndex) =>
        ctx.fillText(
          line,
          x + (tile - ctx.measureText(line).width) / 2,
          y + (tile - lines.length * 28) / 2 + lineIndex * 28,
        ),
      );
    }
  });
  if (legend.length) {
    let y = gridBottom + 18;
    ctx.font = "bold 28px sans-serif";
    ctx.fillStyle = "#161616";
    ctx.fillText("Color role/description", inset, y);
    y += 40;
    ctx.font = "22px sans-serif";
    for (const role of legend) {
      ctx.fillStyle = role.color;
      ctx.fillRect(inset, y, 24, 24);
      ctx.strokeRect(inset, y, 24, 24);
      ctx.fillStyle = "#161616";
      role.lines.forEach((line, index) =>
        ctx.fillText(line, inset + 38, y + index * 28),
      );
      y += role.lines.length * 28 + 10;
    }
  }
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download =
      (map.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").trim() || "hive-map") +
      ".png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}
