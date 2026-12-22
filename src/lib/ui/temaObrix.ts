import type { ThemeConfig } from "antd";

/** Colores de marca (los mismos de globals.css). */
export const COLORES_OBRIX = {
  naranja: "#ff6600",
  negro: "#171717",
  gris: "#f4f4f4",
  blanco: "#ffffff",
} as const;

/**
 * Tema de Ant Design: naranja como color principal y negro para texto y encabezados.
 * Claro, sin modo oscuro (como el prototipo de Obrix).
 */
export const temaObrix: ThemeConfig = {
  token: {
    colorPrimary: COLORES_OBRIX.naranja,
    colorInfo: COLORES_OBRIX.naranja,
    colorLink: COLORES_OBRIX.naranja,
    colorTextBase: COLORES_OBRIX.negro,
    colorBgLayout: COLORES_OBRIX.gris,
    borderRadius: 6,
    fontFamily: "var(--font-geist-sans), Arial, Helvetica, sans-serif",
    fontFamilyCode: "var(--font-geist-mono), ui-monospace, monospace",
  },
  components: {
    // Botón principal naranja con texto negro: el mismo contraste que el resto del sitio
    Button: { primaryColor: COLORES_OBRIX.negro, colorPrimaryTextHover: COLORES_OBRIX.negro, primaryShadow: "none" },
    Table: { headerBg: COLORES_OBRIX.gris, headerColor: COLORES_OBRIX.negro },
    Menu: { itemSelectedColor: COLORES_OBRIX.negro, itemSelectedBg: "#fff0e6" },
    Layout: { headerBg: COLORES_OBRIX.negro, headerColor: COLORES_OBRIX.blanco, bodyBg: COLORES_OBRIX.gris },
  },
};
