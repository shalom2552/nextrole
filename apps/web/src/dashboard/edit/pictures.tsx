type Rect = readonly [x: number, y: number, width: number, height: number, look?: "accent" | "outline" | "dashed"];

const stats = (y: number, height: number): Rect[] => [0, 11.33, 22.67, 34].map((x) => [x, y, 10, height]);

const pills = (n: number): Rect[] => {
  const start = (44 - (n * 12 + (n - 1) * 3)) / 2;
  return Array.from({ length: n }, (_, index) => [start + index * 15, 11, 12, 8, "accent"]);
};

const drawings = {
  sides: {
    none: [[0, 0, 44, 30]],
    left: [
      [0, 0, 12, 30, "accent"],
      [14, 0, 30, 30],
    ],
    right: [
      [0, 0, 30, 30],
      [32, 0, 12, 30, "accent"],
    ],
    both: [
      [0, 0, 10, 30, "accent"],
      [12, 0, 20, 30],
      [34, 0, 10, 30, "accent"],
    ],
  },
  columns: {
    1: [[0, 0, 44, 30]],
    2: [
      [0, 0, 21, 30],
      [23, 0, 21, 30],
    ],
    3: [
      [0, 0, 13, 30],
      [15.5, 0, 13, 30],
      [31, 0, 13, 30],
    ],
  },
  heights: {
    even: [
      [0, 0, 21, 14],
      [23, 0, 21, 14],
      [0, 16, 21, 14],
      [23, 16, 21, 14],
    ],
    masonry: [
      [0, 0, 21, 18],
      [23, 0, 21, 9],
      [0, 20, 21, 10],
      [23, 11, 21, 19],
    ],
    stacks: [
      [0, 0, 13, 10],
      [0, 12, 13, 14],
      [15.5, 0, 13, 20],
      [31, 0, 13, 8],
      [31, 10, 13, 10],
    ],
  },
  show: {
    hidden: [[0.6, 4.6, 42.8, 20.8, "dashed"]],
    greeting: [
      [0, 8, 28, 6, "accent"],
      [0, 17, 38, 4],
    ],
    numbers: [[0, 2, 24, 6, "accent"], [0, 10, 32, 3], ...stats(17, 11)],
    buttons: [[0, 2, 20, 6, "accent"], [0, 10, 26, 3], [33, 2, 11, 7, "accent"], ...stats(17, 11)],
  },
  look: {
    card: [
      [0.6, 2.6, 42.8, 24.8, "outline"],
      [6, 9, 22, 5, "accent"],
      [6, 17, 30, 3],
    ],
    page: [
      [0, 9, 24, 5, "accent"],
      [0, 17, 34, 3],
    ],
  },
  buttons: { 1: pills(1), 2: pills(2), 3: pills(3) },
} satisfies Record<string, Record<string, readonly Rect[]>>;

export type Drawing = keyof typeof drawings;

const looks = {
  plain: "fill-current opacity-40",
  accent: "fill-current group-data-[state=checked]/tile:fill-primary",
  outline: "fill-none stroke-current stroke-[1.2]",
  dashed: "fill-none stroke-current stroke-[1.2] [stroke-dasharray:3_2.5]",
};

const drawn: Record<Drawing, Readonly<Record<string, readonly Rect[]>>> = drawings;

export function Picture({ of, value }: { of: Drawing; value: string | number }) {
  const rects = drawn[of][value] ?? [];
  return (
    <svg aria-hidden viewBox="0 0 44 30" className="h-auto w-picture shrink-0 overflow-visible">
      {rects.map(([x, y, width, height, look]) => (
        <rect key={`${x},${y}`} x={x} y={y} width={width} height={height} rx={1.5} className={looks[look ?? "plain"]} />
      ))}
    </svg>
  );
}
