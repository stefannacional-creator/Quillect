/** A sheet of paper on the desk. Every document view renders its content inside one. */
export default function Sheet({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 overflow-y-auto bg-sunken p-6">
      <div className="mx-auto min-h-full max-w-[760px] rounded-control border border-line bg-paper px-6 py-8 sm:px-12 sm:py-12 lg:px-16 lg:py-16">
        {children}
      </div>
    </div>
  );
}
