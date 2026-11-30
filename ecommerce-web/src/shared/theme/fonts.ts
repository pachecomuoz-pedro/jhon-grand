import {
  Inter, Lato, Montserrat, Nunito, Open_Sans, Poppins, Roboto,
} from "next/font/google";

// next/font exige opciones escritas literalmente (sin spread ni variables) y se importa solo
// desde el layout del servidor. El navegador descarga únicamente la fuente que se usa.
const roboto = Roboto({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "500", "700"], variable: "--font-roboto" });
const inter = Inter({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-inter" });
const poppins = Poppins({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "500", "600", "700"], variable: "--font-poppins" });
const montserrat = Montserrat({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-montserrat" });
const openSans = Open_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-open-sans" });
const lato = Lato({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-lato" });
const nunito = Nunito({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-nunito" });

/** Clases que registran las variables CSS de todas las fuentes (van en <html>). */
export const fontVariables = [roboto, inter, poppins, montserrat, openSans, lato, nunito]
  .map((f) => f.variable)
  .join(" ");
