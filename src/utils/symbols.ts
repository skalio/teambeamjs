import colors from "ansi-colors";

export const symbols = {
  tick: "✔",
  info: "ℹ",
  warning: "⚠",
  cross: "✘",
  squareSmall: "◻",
  squareSmallFilled: "◼",
  circle: "◯",
  circleFilled: "◉",
  circleDotted: "◌",
  circleDouble: "◎",
  circleCircle: "ⓞ",
  circleCross: "ⓧ",
  circlePipe: "Ⓘ",
  radioOn: "◉",
  radioOff: "◯",
  checkboxOn: "☒",
  checkboxOff: "☐",
  checkboxCircleOn: "ⓧ",
  checkboxCircleOff: "Ⓘ",
  pointer: "❯",
  triangleUpOutline: "△",
  triangleLeft: "◀",
  triangleRight: "▶",
  triangleLeftOutlined: "◁",
  triangleRightOutlined: "▷",
  lozenge: "◆",
  lozengeOutline: "◇",
  hamburger: "☰",
  smiley: "㋡",
  mustache: "෴",
  star: "★",
  play: "▶",
  nodejs: "⬢",
  oneSeventh: "⅐",
  oneNinth: "⅑",
  oneTenth: "⅒",
  fullHeightBar: "│",
  frameStart: "┌",
  frameGap: "│",
  frameEnd: "└",
  stepActive: "◇",
  stepDone: "◆",
};

/** Colored at use, so they follow the color setting made at startup. */
export const coloredSymbols = {
  get tick() {
    return colors.green(symbols.tick);
  },
  get info() {
    return colors.blue(symbols.info);
  },
  get warning() {
    return colors.yellow(symbols.warning);
  },
  get cross() {
    return colors.red(symbols.cross);
  },
  get stepActive() {
    return colors.cyan(symbols.stepActive);
  },
  get stepDone() {
    return colors.green(symbols.stepDone);
  },
};
