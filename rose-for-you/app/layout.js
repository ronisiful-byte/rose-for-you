import "./globals.css";

export const metadata = {
  title: "A Rose for You • 143 languages",
  description:
    "Personalize a WebGL rose that says “I love you” in 143 languages, share it with a short link, and let it expire on its own.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0c0511",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
