import Birthday from "@/components/birthday/Birthday";
export default function BirthdaysPage() {
 return <><p role="status" className="mobile-birthday-notice fixed inset-x-0 top-24 z-[150] mx-auto max-w-3xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-center text-sm text-amber-950 laptop:top-[132px]">Birthday bookings and payments are not available yet. This is a preview; do not transfer money or upload personal details or payment slips.</p><div inert><Birthday /></div></>;
}
