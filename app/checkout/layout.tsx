import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Checkout — Protocol Bank",
  robots: { index: false, follow: false },
  alternates: { canonical: "https://www.protocolbanks.com/checkout" },
}

export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
