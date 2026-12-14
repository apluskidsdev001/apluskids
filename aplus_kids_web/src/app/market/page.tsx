import Market from "@/components/market/Market";

export default function MarketPage() {
  return <><p role="status" className="mobile-market-notice fixed inset-x-0 top-24 z-[100] mx-auto max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-sm text-amber-950 laptop:top-[132px]">Catalog preview only. Cart, checkout and payments are not available.</p><Market /></>;
}
