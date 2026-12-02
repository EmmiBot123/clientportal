import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/context/AuthContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aronlabz PCB | Custom PCB Design, Fabrication & Live Engineering Portal",
  description:
    "Submit custom PCB work requests, track every engineering stage in real time, inspect staff progress renders, and join live video, voice, and screen-share sessions.",
};

export const viewport: Viewport = {
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
