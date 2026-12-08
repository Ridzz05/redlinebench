import { createTheme } from "@openuidev/react-ui";

/**
 * Editorial Paper & Ink tokens mapped onto OpenUI's ThemeProvider system so
 * `--openui-*` CSS variables and overlays follow RedlineBench's brand palette.
 */
export const redlineLightTheme = createTheme({
  background: "#f6f3ec",
  foreground: "#ffffff",
  sunk: "#efebe2",
  elevated: "#ffffff",
  textNeutralPrimary: "#171614",
  textNeutralSecondary: "#4c4740",
  textNeutralTertiary: "#5d574f",
  interactiveAccentDefault: "#c2410c",
  interactiveAccentHover: "#9a3412",
  textAccentPrimary: "#ffffff",
  dangerBackground: "#fef2f2",
  textDangerPrimary: "#b91c1c",
  successBackground: "#f0fdf4",
  textSuccessPrimary: "#166534",
  alertBackground: "#fefce8",
  textAlertPrimary: "#a16207",
});

export const redlineDarkTheme = createTheme({
  background: "#141311",
  foreground: "#1b1a17",
  sunk: "#11100e",
  elevated: "#1e1d1a",
  textNeutralPrimary: "#f2eee6",
  textNeutralSecondary: "#b7b0a4",
  textNeutralTertiary: "#857e73",
  interactiveAccentDefault: "#ea580c",
  interactiveAccentHover: "#f97316",
  textAccentPrimary: "#ffffff",
  dangerBackground: "#351414",
  textDangerPrimary: "#fca5a5",
  successBackground: "#102a1a",
  textSuccessPrimary: "#86efac",
  alertBackground: "#2e240e",
  textAlertPrimary: "#fde047",
});
